"""Convert a ledger's money columns from rupees (REAL) to whole paise (INTEGER).

Run once per ledger file, with the ERP closed:

    python scripts/migrate-money-to-paise.py data/book1_pakka.db
    python scripts/migrate-money-to-paise.py E:/RadhikaERP/xyz/book2_kaccha.db

What it does:
  1. Refuses to run if the ledger is open in another program.
  2. Copies the ledger to <name>.before-paise-<time>.db with SQLite's backup API.
  3. Rebuilds the four money tables with INTEGER columns, storing
     ROUND(rupees * 100) for every amount. Indexes and foreign keys are kept.
  4. Checks row counts, paise totals, foreign keys and integrity before
     committing. Any mismatch rolls the whole change back.

Running it again on a converted ledger changes nothing.
The column list must match MONEY_FIELDS in src/prisma/money.ts.
"""
from contextlib import closing
from datetime import datetime
from pathlib import Path
import re
import sqlite3
import sys

MONEY = {
    "loans": ["principalAmount", "processingCharges", "otherCharges"],
    "jewellery_items": ["valuation"],
    "payments": ["amount", "principalComponent", "interestComponent", "penaltyComponent", "otherCharges"],
    "ledger_entries": ["amount", "balanceAfter"],
}


def q(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def columns(db: sqlite3.Connection, table: str) -> list[tuple[str, str]]:
    return [(row[1], row[2].upper()) for row in db.execute(f"PRAGMA table_info({q(table)})")]


def paise(column: str) -> str:
    # Half away from zero after trimming binary noise (1.005 * 100 = 100.4999...),
    # matching toPaise() in src/prisma/money.ts.
    return f"CAST(ROUND(ROUND({q(column)} * 100, 6)) AS INTEGER)"


def pending(db: sqlite3.Connection) -> dict[str, list[str]]:
    todo = {}
    for table, wanted in MONEY.items():
        types = dict(columns(db, table))
        if not types:
            sys.exit(f"Table {table} is missing. Is this an ERP ledger?")
        left = [c for c in wanted if c in types and types[c] != "INTEGER"]
        if left:
            todo[table] = left
    return todo


def convert_table(db: sqlite3.Connection, table: str, money: list[str]) -> None:
    ddl = db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()[0]
    extras = [row[0] for row in db.execute(
        "SELECT sql FROM sqlite_master WHERE tbl_name=? AND type IN ('index','trigger') AND sql IS NOT NULL",
        (table,))]
    new_ddl = ddl
    for column in money:
        new_ddl, count = re.subn(
            r'("' + re.escape(column) + r'"|\b' + re.escape(column) + r'\b)(\s+)(REAL|DOUBLE PRECISION|DOUBLE|FLOAT|NUMERIC|DECIMAL(?:\(\s*\d+\s*,\s*\d+\s*\))?)',
            r"\1\2INTEGER", new_ddl, count=1, flags=re.I)
        if count != 1:
            raise RuntimeError(f"Could not find the type of {table}.{column} in: {ddl}")
    temp = f"_paise_{table}"
    new_ddl = re.sub(r"^\s*CREATE TABLE\s+(\"[^\"]+\"|\S+)", f"CREATE TABLE {q(temp)}", new_ddl, count=1, flags=re.I)

    names = [name for name, _ in columns(db, table)]
    select = ", ".join(paise(n) if n in money else q(n) for n in names)
    collist = ", ".join(q(n) for n in names)
    db.execute(f"DROP TABLE IF EXISTS {q(temp)}")
    db.execute(new_ddl)
    db.execute(f"INSERT INTO {q(temp)} ({collist}) SELECT {select} FROM {q(table)}")
    db.execute(f"DROP TABLE {q(table)}")
    db.execute(f"ALTER TABLE {q(temp)} RENAME TO {q(table)}")
    for sql in extras:
        db.execute(sql)


def totals(db: sqlite3.Connection, table: str, money: list[str], expression) -> tuple:
    parts = ", ".join(f"COALESCE(SUM({expression(c)}), 0)" for c in money)
    return db.execute(f"SELECT COUNT(*), {parts} FROM {q(table)}").fetchone()


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    path = Path(sys.argv[1]).resolve()
    if not path.is_file():
        sys.exit(f"No ledger at {path}")

    with closing(sqlite3.connect(path, isolation_level=None, timeout=1)) as db:
        todo = pending(db)
        if not todo:
            print(f"{path.name} already stores money in paise. Nothing to do.")
            return
        try:
            db.execute("BEGIN EXCLUSIVE")
            db.execute("ROLLBACK")
        except sqlite3.OperationalError:
            sys.exit("The ledger is in use. Close the ERP (and Prisma Studio) and run this again.")

        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        backup = path.with_name(f"{path.stem}.before-paise-{stamp}.db")
        with closing(sqlite3.connect(backup)) as copy:
            db.backup(copy)
            if copy.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                sys.exit("The safety copy failed its integrity check. Nothing was changed.")
        print(f"Safety copy: {backup}")

        expected = {t: totals(db, t, cols, paise) for t, cols in todo.items()}
        drift = {}
        for table, cols in todo.items():
            raw = totals(db, table, cols, lambda c: f"{q(c)} * 100")
            drift[table] = [round(r - e, 4) for r, e in zip(raw[1:], expected[table][1:])]

        db.execute("PRAGMA foreign_keys = OFF")
        db.execute("BEGIN IMMEDIATE")
        try:
            for table, cols in todo.items():
                convert_table(db, table, cols)
            for table, cols in todo.items():
                after = totals(db, table, cols, q)
                if after != expected[table]:
                    raise RuntimeError(f"{table} totals changed: {expected[table]} became {after}")
            if db.execute("PRAGMA foreign_key_check").fetchone():
                raise RuntimeError("Foreign key check failed after conversion.")
            if db.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                raise RuntimeError("Integrity check failed after conversion.")
            if pending(db):
                raise RuntimeError("Some money columns are still not INTEGER.")
            db.execute("COMMIT")
        except Exception as error:
            db.execute("ROLLBACK")
            sys.exit(f"Nothing was changed: {error}")
        finally:
            db.execute("PRAGMA foreign_keys = ON")

        print(f"Converted {path.name} to paise.")
        for table, cols in todo.items():
            rows = expected[table][0]
            sums = ", ".join(f"{c} Rs {v / 100:,.2f}" for c, v in zip(cols, expected[table][1:]))
            print(f"  {table}: {rows} rows. {sums}")
            off = [f"{c} {d / 100:+.4f}" for c, d in zip(cols, drift[table]) if abs(d) >= 0.0001]
            if off:
                print(f"    sub paisa amounts rounded away (Rs): {', '.join(off)}")


if __name__ == "__main__":
    main()

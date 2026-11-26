"""Provision the owner's Windows pendrive from the original xyz ledger."""
from contextlib import closing
from pathlib import Path
import os
import re
import sqlite3
import sys
import tempfile
import uuid

directory = Path(sys.argv[1]).resolve()
source = Path("data/book2_kaccha.db").resolve()
target = directory / source.name
marker = directory / ".xyz-volume"
settings = Path(".env")
config = settings.read_text(encoding="utf-8")
paired = re.search(r'^XYZ_VOLUME_ID="([a-f0-9-]+)"$', config, re.M)
if paired and (not marker.exists() or marker.read_text() != paired[1]):
    sys.exit("A different pendrive is paired with xyz.")
if target.exists() and not marker.exists():
    sys.exit("An existing unpaired xyz database is present. It has been preserved.")
if not target.exists():
    if marker.exists() or paired:
        sys.exit("The paired database is missing. Restore an xyz backup before using this drive.")
    directory.mkdir(parents=True, exist_ok=True)
    # The SQLite backup API includes committed transactions in the WAL.
    with tempfile.TemporaryDirectory(dir=directory) as temp:
        snapshot = Path(temp) / "xyz.db"
        with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as src:
            with closing(sqlite3.connect(snapshot)) as dst:
                src.backup(dst)
                if dst.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                    sys.exit("The copied database failed its integrity check.")
                if not dst.execute("SELECT 1 FROM users WHERE active AND role='OWNER'").fetchone():
                    sys.exit("The source ledger needs an active owner.")
        snapshot.rename(target)  # On Windows this fails if the destination exists.
    marker.write_text(str(uuid.uuid4()))

for key, value in {"PENDRIVE_MOUNT_DIR": directory.as_posix(), "XYZ_VOLUME_ID": marker.read_text()}.items():
    line = f'{key}="{value}"'
    if re.search("^" + key + "=", config, re.M):
        config = re.sub("^" + key + "=.*$", lambda _: line, config, flags=re.M)
    else:
        config += "\n" + line + "\n"
with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=settings.parent, delete=False) as staged:
    staged.write(config)
os.replace(staged.name, settings)
print(f"xyz is paired at {directory}. Restart the ERP.")

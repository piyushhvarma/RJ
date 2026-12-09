import { Prisma } from '@prisma/client';

/**
 * Money is stored in the database as whole paise (INTEGER) so ledger totals
 * never drift. The rest of the app keeps working in rupees: this extension
 * converts rupees to paise on the way in and paise to rupees on the way out,
 * for every model query, nested include, filter and aggregate.
 *
 * Raw SQL ($queryRaw*) bypasses this layer: divide money columns by 100.0 there.
 *
 * Rates (interest %, gold rate per gram) and weights are not money and stay REAL.
 */
export const MONEY_FIELDS: Record<string, readonly string[]> = {
  Loan: ['principalAmount', 'processingCharges', 'otherCharges'],
  JewelleryItem: ['valuation'],
  Payment: ['amount', 'principalComponent', 'interestComponent', 'penaltyComponent', 'otherCharges'],
  LedgerEntry: ['amount', 'balanceAfter'],
};

/** Database table name for each model above, used by the schema check and the migration script. */
export const MONEY_TABLES: Record<string, string> = {
  Loan: 'loans',
  JewelleryItem: 'jewellery_items',
  Payment: 'payments',
  LedgerEntry: 'ledger_entries',
};

/** Rupees to whole paise, rounding half away from zero. */
export function toPaise(rupees: number): number {
  if (typeof rupees !== 'number' || !Number.isFinite(rupees)) {
    throw new TypeError(`Invalid money amount: ${String(rupees)}`);
  }
  // toFixed(6) removes binary noise such as 1.005 * 100 = 100.49999999999999.
  const scaled = Number((Math.abs(rupees) * 100).toFixed(6));
  const paise = Math.round(scaled);
  return rupees < 0 ? -paise : paise;
}

/** Whole paise back to rupees. */
export function fromPaise(paise: number): number {
  return paise / 100;
}

type FieldInfo = { money: Set<string>; relations: Map<string, string> };
const models = new Map<string, FieldInfo>();
for (const model of Prisma.dmmf.datamodel.models) {
  const relations = new Map<string, string>();
  for (const field of model.fields) if (field.kind === 'object') relations.set(field.name, field.type);
  models.set(model.name, { money: new Set(MONEY_FIELDS[model.name] ?? []), relations });
}

const isPlainObject = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);

const mapNumbers = (value: unknown, fn: (n: number) => number): unknown => {
  if (typeof value === 'number') return fn(value);
  if (Array.isArray(value)) return value.map(v => mapNumbers(v, fn));
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      // Filter operators (equals, gt, in, not...) and update operators (set, increment, decrement)
      // carry amounts. multiply/divide carry plain factors and must not be scaled.
      out[k] = k === 'multiply' || k === 'divide' ? v : mapNumbers(v, fn);
    }
    return out;
  }
  return value;
};

/** Converts a where/having filter for `model` from rupees to paise. */
export function convertWhere(model: string, where: unknown): unknown {
  const info = models.get(model);
  if (!info || !isPlainObject(where)) return where;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(where)) {
    if (key === 'AND' || key === 'OR' || key === 'NOT') {
      out[key] = Array.isArray(value) ? value.map(v => convertWhere(model, v)) : convertWhere(model, value);
    } else if (info.money.has(key)) {
      out[key] = mapNumbers(value, toPaise);
    } else if (info.relations.has(key)) {
      const target = info.relations.get(key)!;
      if (isPlainObject(value)) {
        const rel: Record<string, unknown> = {};
        let isWrapper = false;
        for (const [op, inner] of Object.entries(value)) {
          if (['some', 'every', 'none', 'is', 'isNot'].includes(op)) {
            isWrapper = true;
            rel[op] = convertWhere(target, inner);
          } else rel[op] = inner;
        }
        out[key] = isWrapper ? rel : convertWhere(target, value);
      } else out[key] = value;
    } else out[key] = value;
  }
  return out;
}

/** Converts create/update `data` for `model` (including nested writes) from rupees to paise. */
export function convertData(model: string, data: unknown): unknown {
  if (Array.isArray(data)) return data.map(d => convertData(model, d));
  const info = models.get(model);
  if (!info || !isPlainObject(data)) return data;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (info.money.has(key)) {
      out[key] = value === null || value === undefined ? value : mapNumbers(value, toPaise);
    } else if (info.relations.has(key) && isPlainObject(value)) {
      out[key] = convertNestedWrite(info.relations.get(key)!, value);
    } else out[key] = value;
  }
  return out;
}

function convertNestedWrite(model: string, write: Record<string, any>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const each = <T>(v: T | T[], fn: (x: T) => unknown) => (Array.isArray(v) ? v.map(fn) : fn(v));
  for (const [op, value] of Object.entries(write)) {
    switch (op) {
      case 'create':
        out[op] = convertData(model, value);
        break;
      case 'createMany':
        out[op] = { ...value, data: convertData(model, value.data) };
        break;
      case 'connectOrCreate':
        out[op] = each(value, (v: any) => ({ ...v, where: convertWhere(model, v.where), create: convertData(model, v.create) }));
        break;
      case 'update':
        // To-one: update is the data itself or { where, data }. To-many: [{ where, data }].
        out[op] = each(value, (v: any) =>
          isPlainObject(v) && 'data' in v && ('where' in v || Object.keys(v).length === 1)
            ? { ...v, where: convertWhere(model, v.where), data: convertData(model, v.data) }
            : convertData(model, v));
        break;
      case 'updateMany':
        out[op] = each(value, (v: any) => ({ ...v, where: convertWhere(model, v.where), data: convertData(model, v.data) }));
        break;
      case 'upsert':
        out[op] = each(value, (v: any) => ({
          ...v,
          where: convertWhere(model, v.where),
          create: convertData(model, v.create),
          update: convertData(model, v.update),
        }));
        break;
      case 'deleteMany':
      case 'delete':
      case 'set':
      case 'disconnect':
      case 'connect':
        out[op] = isPlainObject(value) || Array.isArray(value) ? each(value as any, (v: any) => convertWhere(model, v)) : value;
        break;
      default:
        out[op] = value;
    }
  }
  return out;
}

/** Converts nested where filters inside select/include trees. */
function convertSelection(model: string, selection: unknown): unknown {
  const info = models.get(model);
  if (!info || !isPlainObject(selection)) return selection;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(selection)) {
    if (info.relations.has(key) && isPlainObject(value)) {
      out[key] = convertArgs(info.relations.get(key)!, value);
    } else if (key === '_count' && isPlainObject(value) && isPlainObject(value.select)) {
      const select: Record<string, unknown> = {};
      for (const [rel, v] of Object.entries(value.select)) {
        const target = info.relations.get(rel);
        select[rel] = target && isPlainObject(v) && v.where ? { ...v, where: convertWhere(target, v.where) } : v;
      }
      out[key] = { ...value, select };
    } else out[key] = value;
  }
  return out;
}

export function convertArgs(model: string, args: unknown): unknown {
  if (!isPlainObject(args)) return args;
  const out: Record<string, unknown> = { ...args };
  if ('where' in args) out.where = convertWhere(model, args.where);
  if ('having' in args) out.having = convertWhere(model, args.having);
  if ('data' in args) out.data = convertData(model, args.data);
  if ('create' in args) out.create = convertData(model, args.create);
  if ('update' in args) out.update = convertData(model, args.update);
  if ('include' in args) out.include = convertSelection(model, args.include);
  if ('select' in args) out.select = convertSelection(model, args.select);
  return out;
}

const AGGREGATE_KEYS = new Set(['_sum', '_avg', '_min', '_max']);

/** Converts a query result for `model` from paise to rupees. */
export function convertResult(model: string, result: unknown): unknown {
  if (Array.isArray(result)) return result.map(r => convertResult(model, r));
  const info = models.get(model);
  if (!info || !isPlainObject(result)) return result;
  for (const [key, value] of Object.entries(result)) {
    if (info.money.has(key) && typeof value === 'number') {
      result[key] = fromPaise(value);
    } else if (info.relations.has(key) && value !== null && typeof value === 'object') {
      result[key] = convertResult(info.relations.get(key)!, value);
    } else if (AGGREGATE_KEYS.has(key) && isPlainObject(value)) {
      for (const [field, agg] of Object.entries(value)) {
        if (info.money.has(field) && typeof agg === 'number') value[field] = fromPaise(agg);
      }
    }
  }
  return result;
}

export const moneyExtension = Prisma.defineExtension({
  name: 'money-in-paise',
  query: {
    $allModels: {
      async $allOperations({ model, args, query }) {
        const result = await query(convertArgs(model, args) as typeof args);
        return convertResult(model, result);
      },
    },
  },
});

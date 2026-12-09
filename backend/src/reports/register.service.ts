import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

interface Register {
  title: string;
  source: string;
  date: string;
  columns: Record<string, string>;
  filter?: string;
  rowId?: string;
  loanId?: string;
}
const loan = 'loans l JOIN customers c ON c.id=l.customerId';
/** Money columns hold paise; raw SQL skips the paise layer, so show them as rupees here. */
const rupees = (column: string) => `CASE WHEN ${column} IS NULL THEN NULL ELSE printf('%.2f', ${column} / 100.0) END`;
const identity = { 'Loan number': 'l.loanCode', 'Serial number': 'l.legacyPledgeNo', Customer: 'c.fullName' };
const pledges = { ...identity, Status: 'l.status', 'Principal (₹)': rupees('l.principalAmount'), 'Annual rate (%)': 'l.interestRate' };
const fromLoan = (title: string, filter?: string): Register => ({
  title, source: loan, date: 'coalesce(l.sanctionedDate,l.createdAt)', columns: pledges, filter,
});
const indianDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' });
const registers: Record<string, Register> = {
  pledges: fromLoan('All pledges'),
  open: fromLoan('Open pledges', "l.status IN ('ACTIVE','OVERDUE','HOLD','DISBURSED','NOTICE','AUCTION_ELIGIBLE')"),
  overdue: { ...fromLoan('Past maturity', "l.status IN ('ACTIVE','OVERDUE','NOTICE','HOLD','AUCTION_ELIGIBLE') AND l.maturityDate < ?"), date: 'l.maturityDate' },
  holds: fromLoan('Pledges on hold', "l.status='HOLD'"),
  closures: { ...fromLoan('Closed pledges', "l.status='CLOSED'"), date: 'l.updatedAt' },
  ornaments: { title: 'Ornament valuations', source: loan + ' JOIN jewellery_items j ON j.loanId=l.id', date: 'j.createdAt',
    columns: { ...identity, Item: 'j.itemCode', Ornament: 'j.description', Metal: 'j.metalType', Purity: 'j.purityKarat', 'Gross (g)': 'j.grossWeight', 'Net (g)': 'j.netWeight', 'Rate (₹/g)': 'j.valuationRate', 'Value (₹)': rupees('j.valuation'), Status: 'j.status' } },
  releases: { title: 'Ornaments released', source: loan + ' JOIN jewellery_items j ON j.loanId=l.id', date: 'j.releasedAt', filter: "j.status='RELEASED'",
    columns: { ...identity, Item: 'j.itemCode', Ornament: 'j.description', 'Net (g)': 'j.netWeight', 'Value (₹)': rupees('j.valuation') } },
  collections: { title: 'Payment receipts and reversals', source: loan + ' JOIN payments p ON p.loanId=l.id', date: 'p.paymentDate',
    columns: { ...identity, Receipt: 'p.receiptNumber', Mode: 'p.mode', Status: 'p.lifecycle', 'Received (₹)': rupees('p.amount'), 'Principal (₹)': rupees('p.principalComponent'), 'Interest (₹)': rupees('p.interestComponent'), 'Penalty (₹)': rupees('p.penaltyComponent'), 'Charges (₹)': rupees('p.otherCharges') } },
  ledger: { title: 'Loan ledger entries', source: loan + ' JOIN ledger_entries e ON e.loanId=l.id', date: 'e.createdAt',
    columns: { ...identity, Entry: 'e.type', 'Amount (₹)': rupees('e.amount'), 'Balance after (₹)': rupees('e.balanceAfter'), Reason: 'e.reason' } },
  packets: { title: 'Packet and locker register', source: loan + ' JOIN packets p ON p.loanId=l.id LEFT JOIN storage_locations s ON s.id=p.storageLocationId', date: 'p.createdAt',
    columns: { ...identity, Packet: 'p.packetCode', Location: 's.label', Status: 'p.status' } },
  movements: { title: 'Packet movement history', source: loan + ' JOIN packets p ON p.loanId=l.id JOIN packet_movements m ON m.packetId=p.id LEFT JOIN storage_locations a ON a.id=m.fromLocationId LEFT JOIN storage_locations b ON b.id=m.toLocationId',
    date: 'm.timestamp', columns: { ...identity, Packet: 'p.packetCode', From: 'a.label', To: 'b.label', Reason: 'm.reason' } },
  appraisals: { title: 'Appraisal register', source: loan + ' JOIN appraisals a ON a.loanId=l.id', date: 'a.createdAt', columns: { ...identity, Status: 'a.status', Source: 'a.goldRateSource', Notes: 'a.notes' } },
  documents: { title: 'Loan document register', source: loan + ' JOIN documents d ON d.loanId=l.id', date: 'd.createdAt', columns: { ...identity, Document: 'd.documentCode', Type: 'd.type', Status: 'd.status', Version: 'd.currentVersion' } },
  customers: { title: 'Customer register', source: 'customers c', date: 'c.createdAt', rowId: 'c.id', loanId: "''",
    columns: { Code: 'c.customerCode', Customer: 'c.fullName', Mobile: 'c.mobile', City: 'c.city', 'KYC status': 'c.kycStatus', 'Customer since': 'c.createdAt' } },
  reminders: { title: 'Reminder and notice history', source: 'notifications n JOIN customers c ON c.id=n.customerId LEFT JOIN loans l ON l.id=n.loanId', date: 'n.createdAt', rowId: 'n.id', loanId: 'coalesce(l.id,\'\')',
    columns: { Customer: 'c.fullName', 'Loan number': 'l.loanCode', Type: 'n.type', Status: 'n.status', Sent: 'n.sentAt' } },
  audit: { title: 'Complete activity log', source: 'audit_logs a LEFT JOIN users u ON u.id=a.userId', date: 'a.timestamp', rowId: 'a.id', loanId: "''",
    columns: { Action: 'a.action', Record: 'a.entityType', 'Record ID': 'a.entityId', Owner: 'u.name', Role: 'a.roleAtTime', Result: 'a.result', Reason: 'a.reason', Before: 'a.oldValue', After: 'a.newValue' } },
};
type Filters = { start?: string; end?: string; search?: string; page?: string };
@Injectable()
export class RegisterService {
  constructor(private readonly db: PrismaService) {}
  list() { return Object.entries(registers).map(([id, register]) => ({ id, title: register.title })); }

  async read(id: string, query: Filters, exportAll = false) {
    if (!Object.hasOwn(registers, id)) throw new BadRequestException('Unknown register');
    const reg = registers[id];
    const columns = Object.keys(reg.columns);
    const expr = Object.values(reg.columns);
    const filters: string[] = [];
    const args: (number | string)[] = [];
    const dayMs = 86400000;
    const todayStart = Math.floor((Date.now() + 19800000) / dayMs) * dayMs - 19800000;
    if (reg.filter) {
      filters.push(reg.filter);
      if (id === 'overdue') args.push(todayStart);
    }
    for (const key of ['start','end'] as const) {
      const day = query[key];
      if (!day) continue;
      const date = Date.parse(day + 'T00:00:00.000Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date) || new Date(date).toISOString().slice(0,10) !== day)
        throw new BadRequestException('Invalid date');
      filters.push(reg.date + (key === 'start' ? ' >= ?' : ' < ?'));
      args.push(date - 19800000 + (key === 'end' ? dayMs : 0));
    }
    if (query.start && query.end && query.start > query.end) throw new BadRequestException('Start date follows end date');
    if (query.search?.trim()) {
      filters.push('(' + expr.map(col => 'instr(lower(CAST(' + col + ' AS TEXT)), lower(?)) > 0').join(' OR ') + ')');
      args.push(...expr.map(() => query.search!.trim()));
    }
    const page = Number(query.page ?? 1);
    if (!Number.isSafeInteger(page) || page < 1) throw new BadRequestException('Invalid page');
    const from = ' FROM ' + reg.source + (filters.length ? ' WHERE ' + filters.join(' AND ') : '');
    const select = expr.map((col,i) => col + ' AS c' + i).join(',');
    const rowId = reg.rowId ?? 'l.id';
    const loanId = reg.loanId ?? 'l.id';
    const sql = 'SELECT ' + rowId + ' AS rowId,' + loanId + ' AS loanId, CAST(' + reg.date + ' AS REAL) AS at,' + select + from +
      ' ORDER BY ' + reg.date + ' DESC,' + rowId + ',' + expr.join(',') + (exportAll ? '' : ' LIMIT 100 OFFSET ?');
    type Row = Record<string, string | number | bigint | null>;
    const [count, rows] = await this.db.$transaction([
      this.db.$queryRawUnsafe<{n:bigint}[]>('SELECT count(*) AS n' + from, ...args),
      this.db.$queryRawUnsafe<Row[]>(sql, ...args, ...(exportAll ? [] : [(page-1)*100])),
    ]);
    return { title: reg.title, columns: ['Date', ...columns], total: Number(count[0].n),
      rows: rows.map(row => ({ rowId: row.rowId as string, loanId: row.loanId as string, cells: [
        row.at == null ? '' : indianDate.format(Number(row.at)),
        ...columns.map((_,i) => String(row['c'+i] ?? '')),
      ] })) };
  }
}

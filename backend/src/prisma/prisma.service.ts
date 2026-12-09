import { ServiceUnavailableException, Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getActiveBook, BookType } from './book-context.js';
import { moneyExtension, MONEY_FIELDS, MONEY_TABLES } from './money.js';

/** Schema for a brand new ledger, generated from schema.prisma by `npm run prisma:init-sql`. */
const INIT_SQL = fileURLToPath(new URL('../../prisma/init.sql', import.meta.url));
/**
 * Lookups by customer or loan. Ledgers built from an older schema lack these, so every
 * "loans of this customer" read scanned the whole table (customer search took over a minute
 * on 26,000 loans; 0.1 s with them). Created on start-up if missing: cheap and harmless.
 */
const LEDGER_INDEXES: Array<[name: string, table: string, columns: string]> = [
  ['loans_customerId_idx', 'loans', '"customerId"'],
  ['jewellery_items_loanId_idx', 'jewellery_items', '"loanId"'],
  ['payments_loanId_idx', 'payments', '"loanId"'],
  ['ledger_entries_loanId_createdAt_idx', 'ledger_entries', '"loanId", "createdAt"'],
  ['packets_loanId_idx', 'packets', '"loanId"'],
  ['appraisals_loanId_idx', 'appraisals', '"loanId"'],
  ['documents_loanId_idx', 'documents', '"loanId"'],
  ['customer_documents_customerId_idx', 'customer_documents', '"customerId"'],
  ['jewellery_photos_jewelleryItemId_idx', 'jewellery_photos', '"jewelleryItemId"'],
  ['packet_movements_packetId_idx', 'packet_movements', '"packetId"'],
];
const PAISE_SCRIPT = fileURLToPath(new URL('../../scripts/migrate-money-to-paise.py', import.meta.url));

/**
 * Creates the tables in a brand new ledger, then checks that money columns
 * hold whole paise. A ledger from before that change still holds rupees in
 * REAL columns; reading it through the paise layer would show every amount at
 * 1/100th, so it is refused until it is converted.
 */
export async function prepareLedger(dbPath: string): Promise<void> {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new PrismaClient({ datasources: { db: { url: `file:${dbPath}` } } });
  try {
    const tables = await db.$queryRawUnsafe<unknown[]>("SELECT 1 FROM sqlite_master WHERE type='table' AND name='loans'");
    if (tables.length === 0) {
      if (!fs.existsSync(INIT_SQL)) {
        throw new Error(`New ledger at ${dbPath} needs prisma/init.sql. Run "npm run prisma:init-sql" in backend and rebuild.`);
      }
      const statements = fs.readFileSync(INIT_SQL, 'utf8')
        .split(/;\s*(?:\r?\n|$)/)
        .map(sql => sql.replace(/^\s*--.*$/gm, '').trim())
        .filter(Boolean);
      await db.$transaction(statements.map(sql => db.$executeRawUnsafe(sql)));
    }
    for (const [model, table] of Object.entries(MONEY_TABLES)) {
      const columns = await db.$queryRawUnsafe<Array<{ name: string; type: string }>>(`PRAGMA table_info("${table}")`);
      for (const field of MONEY_FIELDS[model]) {
        const column = columns.find(c => c.name === field);
        if (column && column.type.toUpperCase() !== 'INTEGER') {
          throw new Error(
            `Ledger ${dbPath} still stores money in rupees (${table}.${field} is ${column.type}). ` +
            `Close the ERP and run: python "${PAISE_SCRIPT}" "${dbPath}"`,
          );
        }
      }
    }
    for (const [name, table, columns] of LEDGER_INDEXES) {
      await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "${name}" ON "${table}" (${columns})`).catch(() => undefined);
    }
  } finally {
    await db.$disconnect();
  }
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private book1Client: PrismaClient;
  private book2Client?: PrismaClient;
  private book2Check?: Promise<void>;
  private book2Ready = false;
  private book2Error?: string;

  private book1Path!: string;
  private book2Path!: string;


  constructor() {
    super();
    this.initPaths();
    this.book1Client = PrismaService.createClient(this.book1Path);
    if (this.book2Path) this.book2Client = PrismaService.createClient(this.book2Path);

    const customMethods = new Set([
      'onModuleInit',
      'onModuleDestroy',
      'enableWal',
      'getActiveClient',
      'forBook',
      'getBook1Client',
      'getBook2Client',
      'getStorageInfo',
      'usbConnected',
      'initPaths',
      'createClient',
      'checkBook2',
      'book2Check',
      'book2Ready',
      'book2Error',
      'logger',
      'book1Client',
      'book2Client',
      'book1Path',
      'book2Path',
    ]);

    return new Proxy(this, {
      get(target: any, prop: string | symbol, receiver: any) {
        if (typeof prop === 'string' && customMethods.has(prop)) {
          return Reflect.get(target, prop, receiver);
        }
        const activeClient = target.getActiveClient();
        const value = (activeClient as any)[prop];
        if (typeof value === 'function') {
          return value.bind(activeClient);
        }
        return value;
      },
    });
  }

  /** A ledger client that stores money as paise and hands rupees to the app. */
  static createClient(dbPath: string): PrismaClient {
    const client = new PrismaClient({ datasources: { db: { url: `file:${dbPath}` } } });
    return client.$extends(moneyExtension) as unknown as PrismaClient;
  }

  private initPaths() {
    const defaultDataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(defaultDataDir)) {
      fs.mkdirSync(defaultDataDir, { recursive: true });
    }

    // Book 1 (Pakka) Path
    const rawBook1 = process.env.BOOK1_DATABASE_URL || process.env.DATABASE_URL || 'file:./data/book1_pakka.db';
    this.book1Path = rawBook1.replace(/^file:/, '');
    if (!path.isAbsolute(this.book1Path)) {
      this.book1Path = path.resolve(process.cwd(), this.book1Path);
    }

    // Book 2 (Kaccha / Pen Drive) Path
    const pendriveDir = process.env.PENDRIVE_MOUNT_DIR?.trim();
    this.book2Path = pendriveDir && path.isAbsolute(pendriveDir)
      ? path.join(pendriveDir, 'book2_kaccha.db') : '';

  }

  async onModuleInit() {
    await prepareLedger(this.book1Path);
    await this.book1Client.$connect();
    await this.enableWal(this.book1Client, 'Gopal Nathmal Varma (Book 1)');

    try {
      if (!this.book2Client || !this.usbConnected()) return;
      await this.checkBook2();
      if (!this.book2Ready) throw new Error(this.book2Error);
      await this.book2Client.$connect();
      await this.enableWal(this.book2Client, 'XYZ (Book 2)');
    } catch (err) {
      this.logger.error(`Failed to connect Book 2 database: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy() {
    await this.book1Client.$disconnect();
    await this.book2Client?.$disconnect();
  }

  private async enableWal(client: PrismaClient, label: string) {
    try {
      await client.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
      await client.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
      this.logger.log(`[WAL Mode Active] Instant disk sync & power-cut protection enabled for ${label}`);
    } catch (e) {
      this.logger.warn(`Could not set WAL mode for ${label}: ${(e as Error).message}`);
    }
  }

  getActiveClient(): PrismaClient {
    const book = getActiveBook();
    return book === 'book2' ? this.getBook2Client() : this.book1Client;
  }

  forBook(book: BookType): PrismaClient {
    return book === 'book2' ? this.getBook2Client() : this.book1Client;
  }

  getBook1Client(): PrismaClient {
    return this.book1Client;
  }

  private usbConnected(): boolean {
    if (!this.book2Path || !process.env.XYZ_VOLUME_ID) return false;
    try {
      return fs.existsSync(this.book2Path) &&
        fs.readFileSync(path.join(path.dirname(this.book2Path), '.xyz-volume'), 'utf8') === process.env.XYZ_VOLUME_ID;
    } catch { return false; }
  }

  getBook2Client(): PrismaClient {
    if (!this.book2Client || !this.usbConnected()) {
      throw new ServiceUnavailableException('Connect the configured xyz pendrive to open this account.');
    }
    if (!this.book2Ready) {
      // The pendrive may be plugged in after start-up: check it once, in the background.
      void this.checkBook2();
      throw new ServiceUnavailableException(this.book2Error ?? 'Opening the xyz ledger. Try again in a moment.');
    }
    return this.book2Client;
  }

  private checkBook2(): Promise<void> {
    this.book2Check ??= prepareLedger(this.book2Path).then(
      () => { this.book2Ready = true; this.book2Error = undefined; },
      (err: Error) => { this.book2Error = err.message; this.book2Check = undefined; },
    );
    return this.book2Check;
  }

  getStorageInfo() {
    const getFileSize = (filePath: string) => {
      try {
        if (fs.existsSync(filePath)) {
          return fs.statSync(filePath).size;
        }
      } catch {}
      return 0;
    };

    return {
      activeBook: getActiveBook(),
      book1: {
        label: 'VARMA',
        path: this.book1Path,
        sizeBytes: getFileSize(this.book1Path),
        isRemovable: false,
      },
      book2: {
        label: 'xyz',
        path: this.book2Path,
        sizeBytes: getFileSize(this.book2Path),
        isRemovable: this.usbConnected(),
      },
    };
  }
}

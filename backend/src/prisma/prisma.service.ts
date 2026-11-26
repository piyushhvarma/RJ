import { ServiceUnavailableException, Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getActiveBook, BookType } from './book-context.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private book1Client: PrismaClient;
  private book2Client?: PrismaClient;

  private book1Path!: string;
  private book2Path!: string;


  constructor() {
    super();
    this.initPaths();
    this.book1Client = new PrismaClient({
      datasources: { db: { url: `file:${this.book1Path}` } },
    });
    if (this.book2Path) this.book2Client = new PrismaClient({
      datasources: { db: { url: `file:${this.book2Path}` } },
    });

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
    await this.book1Client.$connect();
    await this.enableWal(this.book1Client, 'Gopal Nathmal Varma (Book 1)');

    try {
      if (!this.book2Client || !this.usbConnected()) return;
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
    return this.book2Client;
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

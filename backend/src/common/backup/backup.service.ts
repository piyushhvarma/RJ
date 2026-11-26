import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaService } from '../../prisma/prisma.service.js';

type Book = 'book1' | 'book2';
type Progress = { signature: string; day: string; uploadedAt: string | null; error: string | null };
const initial = (): Progress => ({ signature: '', day: '', uploadedAt: null, error: null });

@Injectable()
export class BackupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackupService.name);
  private timer: NodeJS.Timeout | null = null;
  private s3Client: S3Client | null = null;
  private bucketName: string;
  private encryptionKey: string;
  private progress = { book1: initial(), book2: initial() };
  private readonly statusPath = path.resolve(process.cwd(), 'data', 'backup-status.json');
  private startup?: NodeJS.Timeout;
  private isBackingUp = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.encryptionKey =
      this.config.get<string>('BACKUP_VAULT_KEY') || this.config.get<string>('BACKUP_ENCRYPTION_PASSWORD') || '';
    this.bucketName = this.config.get<string>('BACKUP_R2_BUCKET', '');

    const accountId = this.config.get<string>('R2_ACCOUNT_ID');
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY');

    if (this.bucketName && accountId && accessKeyId && secretAccessKey) {
      this.s3Client = new S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId, secretAccessKey },
      });
    }
    this.loadProgress();
  }

  private loadProgress() {
    try {
      const saved = JSON.parse(fs.readFileSync(this.statusPath, 'utf8'));
      for (const book of ['book1', 'book2'] as const) {
        if (saved[book]?.uploadedAt) this.progress[book] = { ...initial(), ...saved[book] };
      }
      return;
    } catch {}

    // Upgrade path for backups made before the consolidated status file existed.
    for (const book of ['book1', 'book2'] as const) {
      try {
        const receipt = path.resolve(process.cwd(), 'data', 'backups', book, book + '_latest.vault.uploaded.json');
        const saved = JSON.parse(fs.readFileSync(receipt, 'utf8'));
        if (saved.bucket === this.bucketName && saved.uploadedAt) this.progress[book].uploadedAt = saved.uploadedAt;
      } catch {}
    }
  }

  private async persistProgress() {
    await fs.promises.mkdir(path.dirname(this.statusPath), { recursive: true });
    const staged = this.statusPath + '.tmp';
    await fs.promises.writeFile(staged, JSON.stringify(this.progress, null, 2));
    await fs.promises.rename(staged, this.statusPath);
  }

  onModuleInit() {
    // Run automated backup every 60 seconds
    const intervalMs = 60 * 1000;
    this.timer = setInterval(() => {
      this.runAutomatedBackup().catch((err) => {
        this.logger.error(`Automated backup failed: ${(err as Error).message}`);
      });
    }, intervalMs);

    // Initial backup on startup (non-blocking)
    this.startup = setTimeout(() => {
      this.runAutomatedBackup().catch(() => {});
    }, 5000);

    this.logger.log('Automated 60-Second Encrypted Cloud Backup Worker initialized.');
  }

  onModuleDestroy() {
    clearTimeout(this.startup);
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /**
   * AES-256-GCM Encryption for raw database buffers.
   */
  encryptBuffer(buffer: Buffer, password: string): Buffer {
    const salt = crypto.randomBytes(16);
    const key = crypto.scryptSync(password, salt, 32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const tag = cipher.getAuthTag();

    // Layout: [Salt (16)] [IV (12)] [Tag (16)] [Encrypted Data]
    return Buffer.concat([salt, iv, tag, encrypted]);
  }

  /**
   * AES-256-GCM Decryption.
   */
  decryptBuffer(encryptedBuffer: Buffer, password: string): Buffer {
    if (encryptedBuffer.length < 44) {
      throw new Error('Invalid backup file: header too short');
    }
    const salt = encryptedBuffer.subarray(0, 16);
    const iv = encryptedBuffer.subarray(16, 28);
    const tag = encryptedBuffer.subarray(28, 44);
    const ciphertext = encryptedBuffer.subarray(44);

    const key = crypto.scryptSync(password, salt, 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }

  private async backupBook(book: Book, source: string) {
    const state = this.progress[book];
    if (!source || !fs.existsSync(source)) throw new Error('Storage disconnected');
    if (!this.encryptionKey) throw new Error('Set the backup encryption password');
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const signature = [source, source + '-wal'].map(file => {
      const stat = fs.statSync(file, { throwIfNoEntry: false, bigint: true });
      return stat ? [stat.ino, stat.size, stat.mtimeNs].join('-') : '';
    }).join('/');
    const vaultDir = path.join(path.dirname(source), 'backups', book);
    await fs.promises.mkdir(vaultDir, { recursive: true });
    const latest = path.join(vaultDir, book + '_latest.vault');
    const latestReceipt = latest + '.uploaded.json';
    if (signature !== state.signature || !fs.existsSync(latest)) {
      const snapshot = path.join(vaultDir, crypto.randomUUID() + '.tmp');
      try {
        await this.prisma.forBook(book).$executeRawUnsafe('VACUUM INTO ?', snapshot);
        const encrypted = this.encryptBuffer(await fs.promises.readFile(snapshot), this.encryptionKey);
        await fs.promises.writeFile(latest + '.tmp', encrypted);
        await fs.promises.rename(latest + '.tmp', latest);
        await fs.promises.rm(latestReceipt, { force: true });
        state.signature = signature;
        state.uploadedAt = null;
      } finally {
        await fs.promises.rm(snapshot, { force: true });
      }
    }
    // Persist a dated recovery point even when the network is down.
    if (state.day !== day) {
      const daily = path.join(vaultDir, day + '.vault');
      if (!fs.existsSync(daily)) {
        await fs.promises.copyFile(latest, daily + '.tmp');
        await fs.promises.rename(daily + '.tmp', daily);
      }
      state.day = day;
    }
    if (!this.s3Client) throw new Error('Private cloud backup is not configured');
    const upload = async (file: string, key: string) => {
      await this.s3Client!.send(new PutObjectCommand({ Bucket: this.bucketName, Key: key,
        Body: await fs.promises.readFile(file), ContentType: 'application/octet-stream' }));
    };
    if (!state.uploadedAt) {
      await upload(latest, 'vault/' + book + '_latest.vault');
      state.uploadedAt = new Date().toISOString();
      await fs.promises.writeFile(latestReceipt, JSON.stringify({ bucket: this.bucketName, uploadedAt: state.uploadedAt }));
    }
    for (const file of await fs.promises.readdir(vaultDir)) {
      if (!/^\d{4}-\d{2}-\d{2}\.vault$/.test(file)) continue;
      const daily = path.join(vaultDir, file);
      const receipt = daily + '.uploaded';
      if (fs.existsSync(receipt) && await fs.promises.readFile(receipt, 'utf8') === this.bucketName) continue;
      await upload(daily, 'vault/' + book + '/daily/' + file);
      await fs.promises.writeFile(receipt, this.bucketName);
    }
    state.error = null;
    return true;
  }

  async runAutomatedBackup() {
    if (this.isBackingUp) return { book1Uploaded: false, book2Uploaded: false };
    this.isBackingUp = true;
    try {
      const info = this.prisma.getStorageInfo();
      const attempt = async (book: Book) => {
        try { return await this.backupBook(book, book === 'book2' && !info.book2.isRemovable ? '' : info[book].path); }
        catch (error) {
          this.progress[book].error = (error as Error).message;
          this.logger.warn(book + ' backup: ' + this.progress[book].error);
          return false;
        }
      };
      const [book1Uploaded, book2Uploaded] = await Promise.all([attempt('book1'), attempt('book2')]);
      return { book1Uploaded, book2Uploaded };
    } finally {
      await this.persistProgress();
      this.isBackingUp = false;
    }
  }

  /**
   * One-click restore from encrypted cloud backup or local backup.
   */
  async restoreFromCloud(book: 'book1' | 'book2', password: string): Promise<{ success: boolean; bytesRestored: number; recoveredPath: string }> {
    if (!this.s3Client) {
      throw new Error('Cloud storage (R2) is not configured.');
    }

    const key = `vault/${book}_latest.vault`;
    const res = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );

    const streamToBuffer = async (stream: any): Promise<Buffer> => {
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.from(chunk));
      return Buffer.concat(chunks);
    };

    const encryptedData = await streamToBuffer(res.Body);
    const decryptedDb = this.decryptBuffer(encryptedData, password);

    const storageInfo = this.prisma.getStorageInfo();
    const targetPath = book === 'book1' ? storageInfo.book1.path : storageInfo.book2.path;

    // Stage recovery beside the database. Replacing an open SQLite file can lose committed WAL data.
    if ((book === 'book2' && !storageInfo.book2.isRemovable) || !targetPath || !fs.existsSync(targetPath)) throw new Error('Connect the account storage first');
    const recoveredPath = targetPath + '.' + crypto.randomUUID() + '.recovered';
    await fs.promises.writeFile(recoveredPath, decryptedDb, { flag: 'wx' });
    return { success: true, bytesRestored: decryptedDb.length, recoveredPath };
  }

  getStatus() {
    const info = this.prisma.getStorageInfo();
    const status = (book: Book) => ({
      connected: book === 'book2' ? info.book2.isRemovable : fs.existsSync(info.book1.path),
      uploadedAt: this.progress[book].uploadedAt,
      error: this.progress[book].error,
    });
    return { cloudConfigured: !!this.s3Client, book1: status('book1'), book2: status('book2') };
  }
}

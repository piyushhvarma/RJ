import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Test } from '@nestjs/testing';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

describe('Owner access and collateral release', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let directory: string;
  let authorization: string;
  let secondAuthorization: string;
  let loanId: string;
  let packetId: string;

  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'erp-test-'));
    await writeFile(path.join(directory, 'test.db'), '', { flag: 'wx' });
    const url = 'file:' + path.join(directory, 'test.db').replaceAll('\\', '/');
    vi.stubEnv('DATABASE_URL', url);
    vi.stubEnv('BOOK1_DATABASE_URL', url);
    const removable = path.join(directory, 'removable');
    const media = path.join(removable, 'uploads', 'documents', '2026', '01');
    await mkdir(media, { recursive: true });
    await writeFile(path.join(media, 'fixture.bin'), 'fixture media');
    const volume = randomUUID();
    await writeFile(path.join(removable, '.xyz-volume'), volume);
    vi.stubEnv('PENDRIVE_MOUNT_DIR', removable);
    vi.stubEnv('XYZ_VOLUME_ID', volume);
    vi.stubEnv('JWT_SECRET', randomUUID());
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate'],
      { stdio: 'pipe' });
    db = new PrismaClient({ datasourceUrl: url });
    const password = randomUUID();
    const email = 'owner@example.test';
    const owner = await db.user.create({ data: {
      employeeCode: 'TEST', name: 'Test Owner', email, passwordHash: await bcrypt.hash(password, 4), role: 'OWNER',
    } });
    const customer = await db.customer.create({ data: {
      fullName: 'Test Customer', customerCode: 'C-1', createdById: owner.id,
    } });
    const loan = await db.loan.create({ data: {
      loanCode: 'L-1', customerId: customer.id, status: 'ACTIVE', principalAmount: 100, createdById: owner.id,
      ledgerEntries: { create: { type: 'DISBURSEMENT', amount: 100, balanceAfter: 100, createdById: owner.id } },
      packet: { create: { packetCode: 'P-1', status: 'STORED', createdById: owner.id } },
    }, include: { packet: true } });
    loanId = loan.id;
    packetId = loan.packet!.id;

    // Take a consistent snapshot of the synthetic ledger, including its owner ID.
    await db.$executeRawUnsafe('VACUUM INTO ?', path.join(removable, 'book2_kaccha.db'));

    // Use Nest's emitted constructor metadata and disable the scheduled backup worker.
    const { AppModule } = require('../dist/app.module.js');
    const { BackupService } = require('../dist/common/backup/backup.service.js');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BackupService).useValue({}).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    const login = await request(app.getHttpServer()).post('/auth/login').send({ email, password }).expect(201);
    authorization = 'Bearer ' + login.body.accessToken;
    const secondLogin = await request(app.getHttpServer()).post('/auth/login').set('x-book', 'book2')
      .send({ email, password }).expect(201);
    secondAuthorization = 'Bearer ' + secondLogin.body.accessToken;
  }, 60000);

  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
    vi.unstubAllEnvs();
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it('allows the signed-in ledger and requires separate authorization for the other ledger', async () => {
    const http = request(app.getHttpServer());
    await http.get('/customers').set('Authorization', authorization).expect(200);
    await http.get('/customers').set('Authorization', authorization).set('x-book', 'book2').expect(401);
    await http.get('/customers').set('Authorization', secondAuthorization).set('x-book', 'book2').expect(200);
  });

  it('requires authentication for legacy media and telemetry', async () => {
    const http = request(app.getHttpServer());
    await http.get('/uploads/customers/2026/01/fixture.png').expect(401);
    await http.post('/audit/telemetry').send({ events: [] }).expect(401);
  });

  it('serves authenticated media from its ledger with private cache headers', async () => {
    const http = request(app.getHttpServer());
    const media = await http.get('/uploads/documents/2026/01/fixture.bin?book=book2')
      .set('Authorization', secondAuthorization).expect(200);
    expect(media.body.toString()).toBe('fixture media');
    expect(media.headers['cache-control']).toBe('private, no-store');
    await http.get('/uploads/documents/2026/01/fixture.bin').set('Authorization', authorization).expect(404);
  });

  it('keeps search text and URL parameters out of telemetry', async () => {
    const http = request(app.getHttpServer());
    await http.post('/audit/telemetry').set('Authorization', authorization).send({
      events: [{ pageUrl: '/customers?q=private', eventType: 'SEARCH', details: { query: 'private', queryLength: 7 } }],
    }).expect(201, { recorded: 1 });
    const feed = await http.get('/audit/telemetry/live').set('Authorization', authorization).expect(200);
    expect(feed.body[0]).toMatchObject({ pageUrl: '/customers', book: 'book1' });
    expect(feed.body[0].details).toEqual({ queryLength: 7 });
  });

  it('rolls back incomplete settlements and issues one release receipt', async () => {
    const http = request(app.getHttpServer());
    const body = { loanId, principalRefund: 100, interestRefund: 5, verifiedJewelleryCount: true,
      biometricOverrideReason: 'Owner checked the fixture identity document' };
    const settle = (data: typeof body) => http.post('/loans/form9-settle-release').set('Authorization', authorization).send(data);
    await settle(body).expect(400);
    await http.post('/packets/' + packetId + '/retrieve').set('Authorization', authorization)
      .send({ reason: 'Settlement' }).expect(201);
    await settle({ ...body, principalRefund: 99 }).expect(400);
    await settle({ ...body, verifiedJewelleryCount: false }).expect(400);
    await settle({ ...body, biometricOverrideReason: '' }).expect(400);
    expect(await db.payment.count()).toBe(0);
    await settle(body).expect(201);
    await settle(body).expect(400);
    expect(await db.payment.count()).toBe(1);
    expect((await db.packet.findUniqueOrThrow({ where: { id: packetId } })).status).toBe('RELEASED');
    const pdf = await http.get('/documents/closure-receipt/' + loanId + '/pdf')
      .set('Authorization', authorization).expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
  });
});

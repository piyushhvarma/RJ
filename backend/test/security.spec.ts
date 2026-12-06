import { afterEach, expect, it, vi } from 'vitest';
import { IdGeneratorService } from '../src/common/services/id-generator.service.js';
import { MockBiometricAdapter } from '../src/biometric/mock-biometric.adapter.js';
import { ReportsService } from '../src/reports/reports.service.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';

afterEach(() => vi.unstubAllEnvs());

it('requires a configured serial override PIN', () => {
  const ids = new IdGeneratorService({} as PrismaService);
  vi.stubEnv('SERIAL_OVERRIDE_PIN', '');
  expect(() => ids.verifySerialOverridePin()).toThrow();
  vi.stubEnv('SERIAL_OVERRIDE_PIN', 'test-pin');
  expect(() => ids.verifySerialOverridePin('test-pin')).not.toThrow();
});

it('requires scanner hardware for biometric verification', async () => {
  vi.stubEnv('BIOMETRIC_DEVICE_ONLINE', 'true');
  const adapter = new MockBiometricAdapter();
  expect((await adapter.getDeviceStatus()).online).toBe(false);
  expect((await adapter.enrollCustomer()).success).toBe(false);
  expect((await adapter.verifyCustomer()).result).toBe('DEVICE_ERROR');
});

it('quotes CSV text and preserves numeric amounts', async () => {
  const reports = new ReportsService({} as PrismaService);
  vi.spyOn(reports, 'getCustomerReport').mockResolvedValue({
    acquisition: {}, kycMissingTracker: {},
    topBorrowers: [{ customerCode: 'C1', fullName: 'A, "B"', mobile: '+123', activeLoansCount: 2, activeExposure: 42 }],
  } as Awaited<ReturnType<typeof reports.getCustomerReport>>);
  expect(await reports.generateCsv('customers')).toContain(`"C1","A, ""B""","'+123",2,42`);
});

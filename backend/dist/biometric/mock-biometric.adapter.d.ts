import type { BiometricAdapter, EnrollmentResult, VerificationResult } from './biometric.interface.js';
export declare class MockBiometricAdapter implements BiometricAdapter {
    enrollCustomer(): Promise<EnrollmentResult>;
    verifyCustomer(): Promise<VerificationResult>;
    getDeviceStatus(): Promise<{
        deviceId: string;
        online: boolean;
        message: string;
    }>;
}

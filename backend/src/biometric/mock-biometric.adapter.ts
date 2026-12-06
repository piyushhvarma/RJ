import { Injectable } from '@nestjs/common';
import type { BiometricAdapter, EnrollmentResult, VerificationResult } from './biometric.interface.js';

/** The installed adapter has no scanner SDK. Only a hardware adapter can attest a match. */
@Injectable()
export class MockBiometricAdapter implements BiometricAdapter {
  async enrollCustomer(): Promise<EnrollmentResult> {
    return { success: false, templateRef: '', deviceId: 'HARDWARE_DISCONNECTED' };
  }

  async verifyCustomer(): Promise<VerificationResult> {
    return { result: 'DEVICE_ERROR', deviceId: 'HARDWARE_DISCONNECTED' };
  }

  async getDeviceStatus() {
    return { deviceId: 'NONE', online: false, message: 'No fingerprint scanner adapter configured' };
  }
}

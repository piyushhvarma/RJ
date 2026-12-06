var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
let MockBiometricAdapter = class MockBiometricAdapter {
    async enrollCustomer() {
        return { success: false, templateRef: '', deviceId: 'HARDWARE_DISCONNECTED' };
    }
    async verifyCustomer() {
        return { result: 'DEVICE_ERROR', deviceId: 'HARDWARE_DISCONNECTED' };
    }
    async getDeviceStatus() {
        return { deviceId: 'NONE', online: false, message: 'No fingerprint scanner adapter configured' };
    }
};
MockBiometricAdapter = __decorate([
    Injectable()
], MockBiometricAdapter);
export { MockBiometricAdapter };
//# sourceMappingURL=mock-biometric.adapter.js.map
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { IsBoolean, IsOptional, IsString } from 'class-validator';
export class CloseLoanDto {
    notes;
    customerSignatureUrl;
    customerPhotoUrl;
    verifiedJewelleryCount;
    biometricOverrideReason;
}
__decorate([
    IsOptional(),
    IsString(),
    __metadata("design:type", String)
], CloseLoanDto.prototype, "notes", void 0);
__decorate([
    IsOptional(),
    IsString(),
    __metadata("design:type", String)
], CloseLoanDto.prototype, "customerSignatureUrl", void 0);
__decorate([
    IsOptional(),
    IsString(),
    __metadata("design:type", String)
], CloseLoanDto.prototype, "customerPhotoUrl", void 0);
__decorate([
    IsBoolean(),
    __metadata("design:type", Boolean)
], CloseLoanDto.prototype, "verifiedJewelleryCount", void 0);
__decorate([
    IsOptional(),
    IsString(),
    __metadata("design:type", String)
], CloseLoanDto.prototype, "biometricOverrideReason", void 0);
//# sourceMappingURL=close-loan.dto.js.map
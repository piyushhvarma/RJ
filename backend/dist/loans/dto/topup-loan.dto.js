var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsPositive, IsString, Min } from 'class-validator';
import { PaymentMode } from '@prisma/client';
export var TopUpMode;
(function (TopUpMode) {
    TopUpMode["RENEW_INTEREST_ONLY"] = "RENEW_INTEREST_ONLY";
    TopUpMode["RENEW_PARTIAL_PRINCIPAL"] = "RENEW_PARTIAL_PRINCIPAL";
    TopUpMode["RENEW_WITH_INTEREST_DEDUCTED"] = "RENEW_WITH_INTEREST_DEDUCTED";
    TopUpMode["DIRECT_TOPUP"] = "DIRECT_TOPUP";
})(TopUpMode || (TopUpMode = {}));
export class TopUpLoanDto {
    mode;
    topupAmount;
    principalPaid;
    interestDeducted;
    netDisbursed;
    paymentMode;
    notes;
    customerPhotoUrl;
    customerSignatureUrl;
    tenureMonths;
    biometricVerified;
}
__decorate([
    IsEnum(TopUpMode),
    __metadata("design:type", String)
], TopUpLoanDto.prototype, "mode", void 0);
__decorate([
    IsNumber(),
    Min(0),
    __metadata("design:type", Number)
], TopUpLoanDto.prototype, "topupAmount", void 0);
__decorate([
    IsOptional(),
    IsNumber(),
    Min(0),
    __metadata("design:type", Number)
], TopUpLoanDto.prototype, "principalPaid", void 0);
__decorate([
    IsOptional(),
    IsNumber(),
    Min(0),
    __metadata("design:type", Number)
], TopUpLoanDto.prototype, "interestDeducted", void 0);
__decorate([
    IsNumber(),
    Min(0),
    __metadata("design:type", Number)
], TopUpLoanDto.prototype, "netDisbursed", void 0);
__decorate([
    IsOptional(),
    IsEnum(PaymentMode),
    __metadata("design:type", String)
], TopUpLoanDto.prototype, "paymentMode", void 0);
__decorate([
    IsOptional(),
    IsString(),
    __metadata("design:type", String)
], TopUpLoanDto.prototype, "notes", void 0);
__decorate([
    IsOptional(),
    IsString(),
    __metadata("design:type", String)
], TopUpLoanDto.prototype, "customerPhotoUrl", void 0);
__decorate([
    IsOptional(),
    IsString(),
    __metadata("design:type", String)
], TopUpLoanDto.prototype, "customerSignatureUrl", void 0);
__decorate([
    IsOptional(),
    IsNumber(),
    IsPositive(),
    __metadata("design:type", Number)
], TopUpLoanDto.prototype, "tenureMonths", void 0);
__decorate([
    IsOptional(),
    IsBoolean(),
    __metadata("design:type", Boolean)
], TopUpLoanDto.prototype, "biometricVerified", void 0);
//# sourceMappingURL=topup-loan.dto.js.map
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Body, Controller, Get, Param, Post, Query, UseGuards, } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { LoansService } from './loans.service.js';
import { InterestService } from '../interest/interest.service.js';
import { CreateLoanDto } from './dto/create-loan.dto.js';
import { DisburseLoanDto } from './dto/disburse-loan.dto.js';
import { ListLoansDto } from './dto/list-loans.dto.js';
import { TopUpLoanDto } from './dto/topup-loan.dto.js';
import { CloseLoanDto } from './dto/close-loan.dto.js';
import { CounterOriginationDto, Form9SodReturnDto, } from './dto/counter-origination.dto.js';
let LoansController = class LoansController {
    loansService;
    interestService;
    constructor(loansService, interestService) {
        this.loansService = loansService;
        this.interestService = interestService;
    }
    findAll(query) {
        return this.loansService.findAll(query);
    }
    create(dto, user) {
        return this.loansService.create(dto, user);
    }
    getNextSerial() {
        return this.loansService.getNextSerial();
    }
    lookupSerial(serial) {
        return this.loansService.checkSerialAvailability(serial ?? '');
    }
    verifySerialOverride(pin) {
        return this.loansService.verifySerialOverridePin(pin);
    }
    counterOriginate(dto, user) {
        return this.loansService.counterOriginate(dto, user);
    }
    settleAndReleaseForm9(dto, user) {
        return this.loansService.settleAndReleaseForm9(dto, user);
    }
    findOne(id) {
        return this.loansService.findById(id);
    }
    getSettlementQuote(id, asOfDate) {
        const targetDate = asOfDate ? new Date(asOfDate) : new Date();
        return this.interestService.calculateSettlementQuote(id, targetDate);
    }
    allocatePayment(id, amount, asOfDate) {
        const amt = parseFloat(amount) || 0;
        const targetDate = asOfDate ? new Date(asOfDate) : new Date();
        return this.interestService.allocatePayment(id, amt, targetDate);
    }
    disburse(id, dto, user) {
        return this.loansService.disburse(id, dto, user);
    }
    topupOrRenew(id, dto, user) {
        return this.loansService.topupOrRenew(id, dto, user);
    }
    getClosureChecklist(id) {
        return this.loansService.getClosureChecklist(id);
    }
    close(id, dto, user) {
        return this.loansService.closeLoan(id, dto, user);
    }
    updateBox(id, boxLabel, user) {
        return this.loansService.updateBox(id, boxLabel, user);
    }
};
__decorate([
    Get(),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListLoansDto]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "findAll", null);
__decorate([
    Post(),
    Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF),
    __param(0, Body()),
    __param(1, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CreateLoanDto, Object]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "create", null);
__decorate([
    Get('next-serial'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "getNextSerial", null);
__decorate([
    Get('serial-lookup'),
    __param(0, Query('serial')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "lookupSerial", null);
__decorate([
    Post('serial-override/verify'),
    Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF),
    __param(0, Body('pin')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "verifySerialOverride", null);
__decorate([
    Post('counter-origination'),
    Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF),
    __param(0, Body()),
    __param(1, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CounterOriginationDto, Object]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "counterOriginate", null);
__decorate([
    Post('form9-settle-release'),
    Roles(UserRole.OWNER, UserRole.MANAGER),
    __param(0, Body()),
    __param(1, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Form9SodReturnDto, Object]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "settleAndReleaseForm9", null);
__decorate([
    Get(':id'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "findOne", null);
__decorate([
    Get(':id/settlement-quote'),
    __param(0, Param('id')),
    __param(1, Query('asOfDate')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "getSettlementQuote", null);
__decorate([
    Get(':id/allocate-payment'),
    __param(0, Param('id')),
    __param(1, Query('amount')),
    __param(2, Query('asOfDate')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "allocatePayment", null);
__decorate([
    Post(':id/disburse'),
    Roles(UserRole.OWNER, UserRole.MANAGER),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, DisburseLoanDto, Object]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "disburse", null);
__decorate([
    Post(':id/topup'),
    Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, TopUpLoanDto, Object]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "topupOrRenew", null);
__decorate([
    Get(':id/closure-checklist'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "getClosureChecklist", null);
__decorate([
    Post(':id/close'),
    Roles(UserRole.OWNER, UserRole.MANAGER),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, CloseLoanDto, Object]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "close", null);
__decorate([
    Post(':id/box'),
    Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF),
    __param(0, Param('id')),
    __param(1, Body('boxLabel')),
    __param(2, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", void 0)
], LoansController.prototype, "updateBox", null);
LoansController = __decorate([
    UseGuards(JwtAuthGuard, RolesGuard),
    Controller('loans'),
    __metadata("design:paramtypes", [LoansService,
        InterestService])
], LoansController);
export { LoansController };
//# sourceMappingURL=loans.controller.js.map
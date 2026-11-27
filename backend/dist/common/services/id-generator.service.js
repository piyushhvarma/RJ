var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BadRequestException, ConflictException, Injectable, UnauthorizedException, } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
let IdGeneratorService = class IdGeneratorService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async next(prefix, tx = this.prisma) {
        const year = new Date().getFullYear();
        const sequence = await tx.idSequence.upsert({
            where: { prefix_year: { prefix, year } },
            create: { prefix, year, lastValue: 1 },
            update: { lastValue: { increment: 1 } },
        });
        const padded = String(sequence.lastValue).padStart(6, '0');
        return `${prefix}-${year}-${padded}`;
    }
    serialOverridePin() {
        return process.env.SERIAL_OVERRIDE_PIN?.trim() || '1968';
    }
    normalizeSerial(value) {
        const trimmed = value.trim();
        if (!/^\d+$/.test(trimmed)) {
            throw new BadRequestException('Loan serial number must contain digits only');
        }
        const numeric = Number(trimmed);
        if (!Number.isSafeInteger(numeric) || numeric < 1) {
            throw new BadRequestException('Loan serial number must be 1 or greater');
        }
        return String(numeric).padStart(3, '0');
    }
    verifySerialOverridePin(pin) {
        if (!pin || pin !== this.serialOverridePin()) {
            throw new UnauthorizedException('Incorrect serial edit PIN');
        }
    }
    async currentLoanSerialValue(tx) {
        const sequence = await tx.idSequence.findUnique({
            where: { prefix_year: { prefix: 'SR', year: 0 } },
        });
        if (sequence)
            return sequence.lastValue;
        const existing = await tx.loan.findMany({
            where: { legacyPledgeNo: { not: null } },
            select: { legacyPledgeNo: true },
        });
        return existing.reduce((highest, loan) => {
            const value = loan.legacyPledgeNo?.trim() ?? '';
            return /^\d+$/.test(value) ? Math.max(highest, Number(value)) : highest;
        }, 0);
    }
    async peekLoanSerial(tx = this.prisma) {
        return String((await this.currentLoanSerialValue(tx)) + 1).padStart(3, '0');
    }
    async claimLoanSerial(requested, overridePin, tx = this.prisma) {
        const expectedSerial = await this.peekLoanSerial(tx);
        if (requested?.trim()) {
            this.verifySerialOverridePin(overridePin);
            const serial = this.normalizeSerial(requested);
            const existing = await tx.loan.findUnique({ where: { legacyPledgeNo: serial } });
            if (existing) {
                throw new ConflictException(`Loan serial ${serial} is already in use`);
            }
            const requestedNumber = Number(serial);
            const current = Number(expectedSerial) - 1;
            await tx.idSequence.upsert({
                where: { prefix_year: { prefix: 'SR', year: 0 } },
                create: { prefix: 'SR', year: 0, lastValue: Math.max(current, requestedNumber) },
                update: requestedNumber > current ? { lastValue: requestedNumber } : {},
            });
            return { serial, overridden: serial !== expectedSerial, expectedSerial };
        }
        const current = Number(expectedSerial) - 1;
        const sequence = await tx.idSequence.upsert({
            where: { prefix_year: { prefix: 'SR', year: 0 } },
            create: { prefix: 'SR', year: 0, lastValue: current + 1 },
            update: { lastValue: { increment: 1 } },
        });
        return {
            serial: String(sequence.lastValue).padStart(3, '0'),
            overridden: false,
            expectedSerial,
        };
    }
    jewelleryItemCode(loanCode, sequenceInLoan) {
        return `${loanCode}-${String(sequenceInLoan).padStart(2, '0')}`;
    }
};
IdGeneratorService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], IdGeneratorService);
export { IdGeneratorService };
//# sourceMappingURL=id-generator.service.js.map
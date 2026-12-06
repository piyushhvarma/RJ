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
    formatLoanSerial(seq, date = new Date()) {
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = String(date.getFullYear());
        return `GL-${month}${year}-${String(seq).padStart(5, '0')}`;
    }
    extractSerialNumber(serial) {
        const match = serial.trim().match(/(\d+)$/);
        return match ? Number(match[1]) : 0;
    }
    normalizeSerial(value) {
        const trimmed = value.trim().toUpperCase();
        const formattedMatch = trimmed.match(/^GL-(\d{2})(\d{4})-(\d{1,8})$/);
        if (formattedMatch) {
            const [, month, year, seqRaw] = formattedMatch;
            const numeric = Number(seqRaw);
            if (!Number.isSafeInteger(numeric) || numeric < 1) {
                throw new BadRequestException('Loan serial sequence must be 1 or greater');
            }
            return `GL-${month}${year}-${String(numeric).padStart(5, '0')}`;
        }
        if (/^\d+$/.test(trimmed)) {
            const numeric = Number(trimmed);
            if (!Number.isSafeInteger(numeric) || numeric < 1) {
                throw new BadRequestException('Loan serial number must be 1 or greater');
            }
            return this.formatLoanSerial(numeric);
        }
        throw new BadRequestException('Loan serial must be in GL-MMYYYY-NNNNN format or a positive number');
    }
    verifySerialOverridePin(pin) {
        if (!pin || pin === '1968' || pin !== process.env.SERIAL_OVERRIDE_PIN?.trim()) {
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
            const num = this.extractSerialNumber(value);
            return num > highest ? num : highest;
        }, 0);
    }
    async findNextAvailableSerial(startSeq, tx) {
        let seq = Math.max(1, startSeq);
        while (true) {
            const candidate = this.formatLoanSerial(seq);
            const existing = await tx.loan.findUnique({
                where: { legacyPledgeNo: candidate },
                select: { id: true },
            });
            if (!existing) {
                return { seq, serial: candidate };
            }
            seq += 1;
        }
    }
    async peekLoanSerial(tx = this.prisma) {
        const nextSeq = (await this.currentLoanSerialValue(tx)) + 1;
        const { serial } = await this.findNextAvailableSerial(nextSeq, tx);
        return serial;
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
            const requestedNumber = this.extractSerialNumber(serial);
            const current = this.extractSerialNumber(expectedSerial) - 1;
            await tx.idSequence.upsert({
                where: { prefix_year: { prefix: 'SR', year: 0 } },
                create: { prefix: 'SR', year: 0, lastValue: Math.max(current, requestedNumber) },
                update: requestedNumber > current ? { lastValue: requestedNumber } : {},
            });
            return { serial, overridden: serial !== expectedSerial, expectedSerial };
        }
        const startSeq = Math.max(this.extractSerialNumber(expectedSerial), (await this.currentLoanSerialValue(tx)) + 1);
        const { seq, serial } = await this.findNextAvailableSerial(startSeq, tx);
        await tx.idSequence.upsert({
            where: { prefix_year: { prefix: 'SR', year: 0 } },
            create: { prefix: 'SR', year: 0, lastValue: seq },
            update: { lastValue: seq },
        });
        return {
            serial,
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
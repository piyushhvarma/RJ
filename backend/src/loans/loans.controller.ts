import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { LoansService } from './loans.service.js';
import { InterestService } from '../interest/interest.service.js';
import { CreateLoanDto } from './dto/create-loan.dto.js';
import { DisburseLoanDto } from './dto/disburse-loan.dto.js';
import { ListLoansDto } from './dto/list-loans.dto.js';
import { TopUpLoanDto } from './dto/topup-loan.dto.js';
import { CloseLoanDto } from './dto/close-loan.dto.js';
import {
  CounterOriginationDto,
  Form9SodReturnDto,
} from './dto/counter-origination.dto.js';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('loans')
export class LoansController {
  constructor(
    private readonly loansService: LoansService,
    private readonly interestService: InterestService,
  ) {}

  @Get()
  findAll(@Query() query: ListLoansDto) {
    return this.loansService.findAll(query);
  }

  @Post()
  @Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF)
  create(@Body() dto: CreateLoanDto, @CurrentUser() user: AuthenticatedUser) {
    return this.loansService.create(dto, user);
  }

  @Get('next-serial')
  getNextSerial() {
    return this.loansService.getNextSerial();
  }

  @Get('serial-lookup')
  lookupSerial(@Query('serial') serial?: string) {
    return this.loansService.checkSerialAvailability(serial ?? '');
  }

  @Post('serial-override/verify')
  @Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF)
  verifySerialOverride(@Body('pin') pin?: string) {
    return this.loansService.verifySerialOverridePin(pin);
  }

  @Post('counter-origination')
  @Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF)
  counterOriginate(
    @Body() dto: CounterOriginationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.loansService.counterOriginate(dto, user);
  }

  @Post('form9-settle-release')
  @Roles(UserRole.OWNER, UserRole.MANAGER)
  settleAndReleaseForm9(
    @Body() dto: Form9SodReturnDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.loansService.settleAndReleaseForm9(dto, user);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.loansService.findById(id);
  }

  @Get(':id/settlement-quote')
  getSettlementQuote(
    @Param('id') id: string,
    @Query('asOfDate') asOfDate?: string,
  ) {
    const targetDate = asOfDate ? new Date(asOfDate) : new Date();
    return this.interestService.calculateSettlementQuote(id, targetDate);
  }

  @Get(':id/allocate-payment')
  allocatePayment(
    @Param('id') id: string,
    @Query('amount') amount: string,
    @Query('asOfDate') asOfDate?: string,
  ) {
    const amt = parseFloat(amount) || 0;
    const targetDate = asOfDate ? new Date(asOfDate) : new Date();
    return this.interestService.allocatePayment(id, amt, targetDate);
  }

  @Post(':id/disburse')
  @Roles(UserRole.OWNER, UserRole.MANAGER)
  disburse(
    @Param('id') id: string,
    @Body() dto: DisburseLoanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.loansService.disburse(id, dto, user);
  }

  @Post(':id/topup')
  @Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER)
  topupOrRenew(
    @Param('id') id: string,
    @Body() dto: TopUpLoanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.loansService.topupOrRenew(id, dto, user);
  }

  @Get(':id/closure-checklist')
  getClosureChecklist(@Param('id') id: string) {
    return this.loansService.getClosureChecklist(id);
  }

  @Post(':id/close')
  @Roles(UserRole.OWNER, UserRole.MANAGER)
  close(
    @Param('id') id: string,
    @Body() dto: CloseLoanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.loansService.closeLoan(id, dto, user);
  }

  @Post(':id/box')
  @Roles(UserRole.OWNER, UserRole.MANAGER, UserRole.STAFF)
  updateBox(
    @Param('id') id: string,
    @Body('boxLabel') boxLabel: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.loansService.updateBox(id, boxLabel, user);
  }
}

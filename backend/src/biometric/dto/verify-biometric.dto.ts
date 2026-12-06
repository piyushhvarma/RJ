import { IsOptional, IsString } from 'class-validator';

export class VerifyBiometricDto {
  @IsOptional()
  @IsString()
  loanId?: string;
}

export class FallbackBiometricDto {
  @IsString()
  reason: string;

  @IsOptional()
  @IsString()
  approvedById?: string; // owner confirming the fallback

  @IsOptional()
  @IsString()
  loanId?: string;
}

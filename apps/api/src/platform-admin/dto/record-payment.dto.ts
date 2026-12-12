import { IsBoolean, IsIn, IsNumber, IsOptional, IsPositive, IsString, MaxLength, IsInt, Min, Matches } from 'class-validator';

const METHODS = ['MPESA', 'BANK', 'CASH'] as const;

export class RecordPaymentDto {
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsIn(METHODS)
  method!: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  reference?: string;
}

export class SetSuspensionDto {
  @IsBoolean()
  suspended!: boolean;
}

export class SetAgreedPriceDto {
  /** Whole shillings a month, inside the plan's range. */
  @IsNumber()
  @IsPositive()
  monthlyPriceKes!: number;
}

export class SetExtraTillsDto {
  @IsInt()
  @Min(0)
  extraTills!: number;
}

export class SetExtraBranchesDto {
  @IsInt()
  @Min(0)
  extraBranches!: number;
}

export class SetBillingChoiceDto {
  @IsIn(['MONTHLY', 'ANNUAL', 'INSTALMENTS'])
  billingChoice!: 'MONTHLY' | 'ANNUAL' | 'INSTALMENTS';
}

export class ChangePlanDto {
  @IsString()
  @MaxLength(40)
  planTier!: string;
}

export class SetTrialEndDto {
  /** The last day of the trial, YYYY-MM-DD (Kenya time). */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endsOn!: string;
}

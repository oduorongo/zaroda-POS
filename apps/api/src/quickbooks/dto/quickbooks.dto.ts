import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class ConnectQboDto {
  @IsString()
  @MaxLength(2000)
  code!: string;

  @IsString()
  @Matches(/^\d{1,30}$/)
  realmId!: string;

  @IsString()
  @MaxLength(200)
  state!: string;
}

export class QboSettingsDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsOptional()
  startDate?: string;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  /** Zaroda ledger account id -> QuickBooks account id ('' = not matched). */
  @IsObject()
  @IsOptional()
  accountMap?: Record<string, string>;
}

export class QboDayParamDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day!: string;
}

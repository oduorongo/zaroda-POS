import { Type } from 'class-transformer';
import {
  IsBase64,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ImportOptionsDto {
  @IsUUID()
  @IsOptional()
  branchId?: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Choose the date the balances are taken',
  })
  @IsOptional()
  asOf?: string;
}

export class RunImportDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName!: string;

  /** The file as base64. Checked for size after decoding. */
  @IsBase64()
  @MaxLength(7_200_000)
  file!: string;

  /** Anything but false only checks. */
  @IsBoolean()
  @IsOptional()
  dryRun?: boolean;

  @ValidateNested()
  @Type(() => ImportOptionsDto)
  @IsOptional()
  options?: ImportOptionsDto;
}

export class UndoImportDto {
  @IsString()
  @MinLength(3, { message: 'Say why the import is being undone' })
  @MaxLength(500)
  reason!: string;
}

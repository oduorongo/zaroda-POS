import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MaxLength,
  MinLength,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { QuantityMode } from '@prisma/client';

export class CreateProductVariantDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  sku!: string;

  // What people call this option, e.g. "Large loaf 800g". Optional; send an empty string to remove it.
  @IsString()
  @IsOptional()
  @MaxLength(60)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  barcode?: string;

  @IsNumber()
  @Min(0)
  price!: number;

  /** Unit cost - optional, used only by the COGS/margin report (reports/reports.service.ts). */
  @IsNumber()
  @Min(0)
  @IsOptional()
  cost?: number;

  /** What a wholesale customer pays; null (or leaving it out) means the normal price. */
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  wholesalePrice?: number | null;

  // COUNT (default) = sold/stocked in whole units. WEIGHT = fractional
  // quantities allowed (kg, litre, ...) - see schema.prisma's QuantityMode
  // comment. Enforced against every quantity this variant appears in
  // (sales, inventory, batches, transfers, purchase orders, repackaging).
  @IsEnum(QuantityMode)
  @IsOptional()
  quantityMode?: QuantityMode;
}

export class UpdateProductVariantDto extends PartialType(
  CreateProductVariantDto,
) {}

export class GenerateBarcodesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  variantIds!: string[];
}

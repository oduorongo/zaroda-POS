import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, Length, Matches, ValidateNested } from 'class-validator';

const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class OwnTillNumberDto {
  @Transform(upper)
  @IsString()
  @Length(1, 40)
  orderNumber!: string;

  @Transform(upper)
  @IsString()
  @Length(1, 60, { message: 'Type the invoice number (or receipt number) your till printed from KRA' })
  kraInvoiceNo!: string;
}

export class OwnTillNumbersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => OwnTillNumberDto)
  entries!: OwnTillNumberDto[];
}

export class OwnTillListQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Give the day as YYYY-MM-DD, like 2026-12-08.' })
  day?: string;
}

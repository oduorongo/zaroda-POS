import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() || undefined : value;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

class BuyerDto {
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]\d{9}[A-Z]$/, { message: 'A KRA PIN is a letter, 9 digits and a letter, e.g. P051234567X' })
  buyerPin?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  buyerName?: string;
}

export class RequestKraAppInvoiceDto extends BuyerDto {
  @IsString()
  @Length(1, 64)
  saleClientId!: string;
}

export class IssueKraAppInvoiceDto extends BuyerDto {
  @Transform(upper)
  @IsString()
  @Length(1, 60, { message: "Type the receipt number (R#) or invoice number from KRA's receipt" })
  kraInvoiceNo!: string;
}

export class KraAppListQueryDto {
  @IsOptional()
  @IsIn(['WAITING', 'ISSUED'])
  status?: 'WAITING' | 'ISSUED';
}

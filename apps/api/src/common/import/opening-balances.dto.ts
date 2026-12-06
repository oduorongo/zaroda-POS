import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, Matches } from 'class-validator';
import { MAX_OPENING_ROWS } from './opening-balances.util';

export class OpeningBalancesDto {
  /** The day the balances are taken: the last day before the business started using Zaroda. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Choose the date the balances are taken' })
  asOf!: string;

  /** True = only check the rows and say what would happen; nothing is saved. */
  @IsBoolean()
  @IsOptional()
  dryRun?: boolean;

  /** The rows of the file, as the browser read them: one object per row, keyed by column name. */
  @IsArray()
  @ArrayMaxSize(MAX_OPENING_ROWS)
  rows!: Record<string, unknown>[];
}

import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsUUID,
} from 'class-validator';
import { MAX_IMPORT_ROWS } from '../../catalog/catalog-import.util';

export class QbposImportDto {
  /** The rows of the QuickBooks POS file, keyed by its own column names. */
  @IsArray()
  @ArrayMaxSize(MAX_IMPORT_ROWS)
  rows!: Record<string, unknown>[];

  /** Field -> file column, where the owner changed what was found; an empty column means none. */
  @IsObject()
  @IsOptional()
  columns?: Record<string, string>;

  /** True (the default) = only check the file. */
  @IsBoolean()
  @IsOptional()
  dryRun?: boolean;

  /** Items only: the branch that holds the stock on hand. */
  @IsUUID()
  @IsOptional()
  branchId?: string;

  /** Items only: QuickBooks tax code -> Zaroda tax class name (empty = no tax class). */
  @IsObject()
  @IsOptional()
  taxMap?: Record<string, string>;
}

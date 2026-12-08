import { TenantTx } from '../common/prisma/tenant-scoped-prisma.service';

export type RawRow = Record<string, unknown>;

export interface ImportProblem {
  row: number;
  field: string;
  message: string;
}

export interface ImportColumn {
  /** The header in the template, snake_case. */
  name: string;
  required?: boolean;
  /** What the Help sheet says about it. */
  help: string;
  example?: string;
  /** Business types whose template has this column; every type when left out. */
  forTypes?: string[];
}

/** Settings sent with an upload: the branch for opening stock, the day opening balances are taken. */
export interface ImportOptions {
  branchId?: string;
  asOf?: string;
}

export interface ImportContext {
  options: ImportOptions;
  /** The business's first completed import of this kind: plan count limits do not apply. */
  limitExempt: boolean;
}

export interface LimitCheck {
  /** "Rental units" */
  label: string;
  /** What the business would have after the import. */
  after: number;
  /** null = no limit on this plan. */
  limit: number | null;
}

export interface ImportCheck {
  problems: ImportProblem[];
  /** What would be created, by record type: { products: 12 }. */
  willCreate: Record<string, number>;
  /** Count limits this import counts toward, for the preview and the exemption. */
  limits?: LimitCheck[];
  /** Whatever write() needs from the check. */
  plan: unknown;
}

export interface UndoBlocker {
  /** "Customer Jane Wanjiru" */
  record: string;
  /** "has 3 sales" */
  reason: string;
}

/**
 * A kind of record a business can bring in from a spreadsheet (docs/imports/00-data-import.md). Core kinds apply to every
 * business type; a business type adds its own through its module manifest's `importKinds`.
 */
export interface ImportKind {
  kind: string;
  label: string;
  /** One line on what it is for. */
  help: string;
  order: number;
  /** Kinds to import first. */
  requires?: string[];
  columns: ImportColumn[];
  /** Options the upload needs. */
  needs?: (keyof ImportOptions)[];
  /** Business types it is hidden for. */
  hiddenFor?: string[];
  /** Why the plan does not have it (with the plan that does), or null. Features are never exempt. */
  locked?(tx: TenantTx): Promise<string | null>;
  check(tx: TenantTx, rows: RawRow[], ctx: ImportContext): Promise<ImportCheck>;
  write(
    tx: TenantTx,
    check: ImportCheck,
    ctx: ImportContext,
    importId: string,
  ): Promise<Record<string, number>>;
  undoBlockers(tx: TenantTx, importId: string): Promise<UndoBlocker[]>;
  undo(
    tx: TenantTx,
    importId: string,
    reason: string,
  ): Promise<Record<string, number>>;
}

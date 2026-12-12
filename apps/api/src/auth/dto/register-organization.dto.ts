import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SHOP_CATEGORIES } from '../../online-store/shop-categories';

/**
 * `industryType` stays a plain string on Organization (see schema.prisma's
 * comment - not a DB enum), but this is the one place a value for it is
 * ever accepted from a client, so it's validated against the same set the
 * vertical modules actually register manifests for (ModuleRegistryService).
 */
const INDUSTRY_TYPES = ['RETAIL', 'RESTAURANT', 'SALON', 'RENTAL', 'SCHOOL_SUPPLIER', 'UNIFORM_MAKER', 'HOTEL', 'MANUFACTURING', 'SERVICE', 'CONSTRUCTION', 'FARM'] as const;

export class RegisterOrganizationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  organizationName!: string;

  @IsIn(INDUSTRY_TYPES)
  industryType!: string;

  // What it sells, for the marketplace filter. Left out: the usual one for the business type, if it has one.
  @IsIn(SHOP_CATEGORIES)
  @IsOptional()
  businessCategory?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2)
  country?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  ownerFullName!: string;

  @IsEmail()
  ownerEmail!: string;

  @IsString()
  @MinLength(8)
  ownerPassword!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  branchName!: string;

  // First branch's location - shown in platform-admin's tenant list so
  // support/onboarding can tell shops apart by where they actually are,
  // not just by name.
  @IsString()
  @IsOptional()
  @MaxLength(100)
  county?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  subCounty?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  terminalLabel?: string;

  // A shop that sells in-store on another POS: starts on the free Online Shop only plan with the online shop on.
  @IsBoolean()
  @IsOptional()
  onlineOnly?: boolean;

  /** The plan picked on the pricing page; the trial starts on it (default Basic). School suppliers always start on the seasonal plan. */
  @IsIn(['BASIC', 'STANDARD', 'BUSINESS', 'SCHOOL_ORDERS'])
  @IsOptional()
  planTier?: 'BASIC' | 'STANDARD' | 'BUSINESS' | 'SCHOOL_ORDERS';

  /** How they mean to pay once the trial ends. */
  @IsIn(['MONTHLY', 'ANNUAL', 'INSTALMENTS'])
  @IsOptional()
  billingChoice?: 'MONTHLY' | 'ANNUAL' | 'INSTALMENTS';

  /** The ZARODA team member who brought the business in: their id (from their sign-up link), phone or email. */
  @IsString()
  @IsOptional()
  @MaxLength(120)
  salesRef?: string;
}

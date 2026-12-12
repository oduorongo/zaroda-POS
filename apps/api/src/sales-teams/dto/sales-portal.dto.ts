import { SalesAgentStatus } from '@prisma/client';
import { IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { SHOP_CATEGORIES } from '../../online-store/shop-categories';

const INDUSTRY_TYPES = ['RETAIL', 'RESTAURANT', 'SALON', 'RENTAL', 'SCHOOL_SUPPLIER', 'UNIFORM_MAKER', 'HOTEL', 'MANUFACTURING', 'SERVICE', 'FARM'] as const;

/**
 * A team member signing a shop up. The shop starts on a 14-day free trial of the plan chosen (default Basic), like a self-signup.
 * The owner's password may be chosen on the spot; if it is left out, a temporary one is made and shown once.
 */
export class OnboardTenantByAgentDto {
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
  @MinLength(1)
  @MaxLength(200)
  ownerFullName!: string;

  @IsEmail()
  @MaxLength(200)
  ownerEmail!: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  ownerPassword?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  branchName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  county?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subCounty?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  kraPin?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  terminalCount?: number;

  /** Basic, Standard or Business (school suppliers always go on the School Supplier plan), or ONLINE_ONLY: the free online shop for a retail shop that keeps its other POS. */
  @IsOptional()
  @IsIn(['BASIC', 'STANDARD', 'BUSINESS', 'ONLINE_ONLY', 'SCHOOL_ORDERS'])
  planTier?: 'BASIC' | 'STANDARD' | 'BUSINESS' | 'ONLINE_ONLY' | 'SCHOOL_ORDERS';

  /** How the shop will pay after the trial: monthly, the year at once, or the year in instalments. */
  @IsOptional()
  @IsIn(['MONTHLY', 'ANNUAL', 'INSTALMENTS'])
  billingChoice?: 'MONTHLY' | 'ANNUAL' | 'INSTALMENTS';

  /** A monthly price agreed with the shop, only when the plan has a price range (the range is checked). */
  @IsOptional()
  @IsInt()
  @Min(1)
  monthlyPriceKes?: number;

  /** Extra tills on top of the plan's (the plan's limit is checked). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  extraTills?: number;
}

export class AddMemberDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName!: string;

  @IsEmail()
  @MaxLength(200)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class SetMemberStatusDto {
  @IsEnum(SalesAgentStatus)
  status!: SalesAgentStatus;
}

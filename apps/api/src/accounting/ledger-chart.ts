// The chart of accounts every business starts with. Each account the system posts to automatically has a fixed key; the business
// can rename any account, add its own and switch off ones it does not use, but a keyed account always exists so automatic
// postings never fail for want of one. Codes follow the usual order: 1 assets, 2 liabilities, 3 equity, 4 income, 5-6 costs.

export type LedgerAccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';

export const SYSTEM_ACCOUNTS = [
  { key: 'CASH', code: '1000', name: 'Cash on hand', type: 'ASSET' },
  { key: 'PETTY_CASH', code: '1005', name: 'Petty cash', type: 'ASSET' },
  { key: 'MPESA', code: '1010', name: 'M-Pesa', type: 'ASSET' },
  { key: 'BANK', code: '1020', name: 'Bank', type: 'ASSET' },
  { key: 'CARD_CLEARING', code: '1030', name: 'Card payments not yet in the bank', type: 'ASSET' },
  { key: 'AR', code: '1100', name: 'Customers who owe us (debtors)', type: 'ASSET' },
  { key: 'GUEST_AR', code: '1105', name: 'Hotel guests who owe us', type: 'ASSET' },
  { key: 'RENT_AR', code: '1110', name: 'Rent owed by tenants', type: 'ASSET' },
  { key: 'BAD_DEBT_ALLOWANCE', code: '1150', name: 'Set aside for debts that may not be paid', type: 'ASSET' },
  { key: 'WHT_RECEIVABLE', code: '1160', name: 'Withholding tax deducted by customers', type: 'ASSET' },
  { key: 'VAT_INPUT', code: '1165', name: 'VAT paid on purchases (claimable)', type: 'ASSET' },
  { key: 'INVENTORY', code: '1200', name: 'Stock', type: 'ASSET' },
  { key: 'AP', code: '2000', name: 'Suppliers we owe (creditors)', type: 'LIABILITY' },
  { key: 'GRNI', code: '2005', name: 'Goods received, not yet billed', type: 'LIABILITY' },
  { key: 'AP_ZARODA', code: '2010', name: 'Owed to ZARODA', type: 'LIABILITY' },
  { key: 'VAT_OUTPUT', code: '2100', name: 'VAT owed to KRA', type: 'LIABILITY' },
  { key: 'PAYE', code: '2110', name: 'PAYE owed to KRA', type: 'LIABILITY' },
  { key: 'NSSF', code: '2120', name: 'NSSF owed', type: 'LIABILITY' },
  { key: 'SHIF', code: '2130', name: 'SHIF owed', type: 'LIABILITY' },
  { key: 'HOUSING_LEVY', code: '2140', name: 'Housing levy owed', type: 'LIABILITY' },
  { key: 'TIPS_PAYABLE', code: '2150', name: 'Tips owed to staff', type: 'LIABILITY' },
  { key: 'TAILORS_PAYABLE', code: '2160', name: 'Owed to tailors', type: 'LIABILITY' },
  { key: 'CUSTOMER_DEPOSITS', code: '2200', name: 'Customer deposits (lipa polepole)', type: 'LIABILITY' },
  { key: 'TENANT_DEPOSITS', code: '2210', name: 'Tenant deposits held', type: 'LIABILITY' },
  { key: 'SERVICE_UNEARNED', code: '2230', name: 'Installations paid, not yet done', type: 'LIABILITY' },
  { key: 'CAPITAL', code: '3000', name: "Owner's capital", type: 'EQUITY' },
  { key: 'DRAWINGS', code: '3010', name: "Owner's drawings", type: 'EQUITY' },
  { key: 'OPENING_BALANCE', code: '3100', name: 'Opening balances', type: 'EQUITY' },
  { key: 'RETAINED_EARNINGS', code: '3200', name: 'Profit kept from earlier years', type: 'EQUITY' },
  { key: 'SALES', code: '4000', name: 'Sales', type: 'INCOME' },
  { key: 'SERVICE_CHARGE', code: '4010', name: 'Service charge', type: 'INCOME' },
  { key: 'SERVICE_INCOME', code: '4020', name: 'Installation and service income', type: 'INCOME' },
  { key: 'RENT_INCOME', code: '4100', name: 'Rent received', type: 'INCOME' },
  { key: 'RENT_OTHER_INCOME', code: '4110', name: 'Other charges to tenants', type: 'INCOME' },
  { key: 'DEPOSITS_KEPT', code: '4120', name: 'Tenant deposits kept', type: 'INCOME' },
  { key: 'OTHER_INCOME', code: '4200', name: 'Other income', type: 'INCOME' },
  { key: 'SALES_RETURNS', code: '4900', name: 'Refunds and returns', type: 'INCOME' },
  { key: 'COGS', code: '5000', name: 'Cost of goods sold', type: 'EXPENSE' },
  { key: 'EXP_INSTALLATION', code: '5050', name: 'Cost of installation and services', type: 'EXPENSE' },
  { key: 'WASTE', code: '5100', name: 'Stock wasted or lost', type: 'EXPENSE' },
  { key: 'STOCK_COUNT', code: '5110', name: 'Stock count differences', type: 'EXPENSE' },
  { key: 'STOCK_ADJUST', code: '5120', name: 'Stock adjustments and own produce', type: 'EXPENSE' },
  { key: 'SALARIES', code: '6000', name: 'Salaries and wages', type: 'EXPENSE' },
  { key: 'EXP_RENT', code: '6010', name: 'Rent', type: 'EXPENSE' },
  { key: 'EXP_UTILITIES', code: '6020', name: 'Electricity, water and internet', type: 'EXPENSE' },
  { key: 'EXP_AIRTIME', code: '6030', name: 'Airtime and data', type: 'EXPENSE' },
  { key: 'EXP_TRANSPORT', code: '6040', name: 'Transport and fuel', type: 'EXPENSE' },
  { key: 'EXP_REPAIRS', code: '6050', name: 'Repairs and maintenance', type: 'EXPENSE' },
  { key: 'EXP_SUPPLIES', code: '6060', name: 'Supplies (packaging, cleaning, stationery)', type: 'EXPENSE' },
  { key: 'EXP_MARKETING', code: '6070', name: 'Marketing and advertising', type: 'EXPENSE' },
  { key: 'EXP_LICENCES', code: '6080', name: 'Licences, permits and taxes', type: 'EXPENSE' },
  { key: 'EXP_CHARGES', code: '6090', name: 'M-Pesa and bank charges', type: 'EXPENSE' },
  { key: 'ZARODA_FEES', code: '6095', name: 'ZARODA subscription and fees', type: 'EXPENSE' },
  { key: 'BAD_DEBTS', code: '6100', name: 'Bad debts', type: 'EXPENSE' },
  { key: 'EXP_OTHER', code: '6900', name: 'Other expenses', type: 'EXPENSE' },
] as const satisfies readonly { key: string; code: string; name: string; type: LedgerAccountType }[];

/** Extra accounts only construction businesses get (docs/construction): retention both ways and the direct costs of a job. */
export const CONSTRUCTION_ACCOUNTS = [
  { key: 'RETENTION_RECEIVABLE', code: '1170', name: 'Retention held by clients', type: 'ASSET' },
  { key: 'RETENTION_PAYABLE', code: '2220', name: 'Retention held from subcontractors', type: 'LIABILITY' },
  { key: 'SUBCONTRACTORS', code: '5200', name: 'Subcontractor costs', type: 'EXPENSE' },
  { key: 'SITE_MATERIALS', code: '5210', name: 'Materials used on site', type: 'EXPENSE' },
  { key: 'SITE_LABOUR', code: '5300', name: 'Site labour (casual wages)', type: 'EXPENSE' },
] as const satisfies readonly { key: string; code: string; name: string; type: LedgerAccountType }[];

/** Extra accounts only farms get (docs/farm): what feed, field inputs and casual labour cost the farm. */
export const FARM_ACCOUNTS = [
  { key: 'LIVESTOCK', code: '1300', name: 'Livestock (animals and flocks)', type: 'ASSET' },
  { key: 'LIVESTOCK_GAIN', code: '4300', name: 'Change in livestock value', type: 'INCOME' },
  { key: 'FEED_USED', code: '5400', name: 'Feed used', type: 'EXPENSE' },
  { key: 'FARM_INPUTS', code: '5410', name: 'Seed, fertiliser and chemicals used', type: 'EXPENSE' },
  { key: 'FARM_LABOUR', code: '5420', name: 'Farm labour (casual wages)', type: 'EXPENSE' },
] as const satisfies readonly { key: string; code: string; name: string; type: LedgerAccountType }[];

/** What a contractor calls some of the shared accounts: their "sales" are certified work (IPCs). */
export const CONSTRUCTION_NAMES: Record<string, string> = {
  SALES: 'Contract revenue (certified work)',
  SALES_RETURNS: 'Certified work reversed (credit notes)',
};

/** The keyed accounts a business of this type has, named the way that business would say it. */
export const systemAccountsFor = (industryType: string | null | undefined) =>
  industryType === 'CONSTRUCTION'
    ? [...SYSTEM_ACCOUNTS.map((a) => ({ ...a, name: CONSTRUCTION_NAMES[a.key] ?? a.name })), ...CONSTRUCTION_ACCOUNTS]
    : industryType === 'FARM'
      ? [...SYSTEM_ACCOUNTS, ...FARM_ACCOUNTS]
      : [...SYSTEM_ACCOUNTS];

export type AccountKey = (typeof SYSTEM_ACCOUNTS)[number]['key'] | (typeof CONSTRUCTION_ACCOUNTS)[number]['key'] | (typeof FARM_ACCOUNTS)[number]['key'];

/** Where an expense of each category is posted (Salaries recorded as an expense go with payroll). */
export function expenseAccount(category: string): AccountKey {
  if (category === 'SALARIES') return 'SALARIES';
  const key = `EXP_${category}`;
  return SYSTEM_ACCOUNTS.some((a) => a.key === key) ? (key as AccountKey) : 'EXP_OTHER';
}

/** ZARODA's own chart (the platform's books, kept apart from every business's). */
export const PLATFORM_ACCOUNTS = [
  { key: 'CASH', code: '1000', name: 'Cash on hand', type: 'ASSET' },
  { key: 'PETTY_CASH', code: '1005', name: 'Petty cash', type: 'ASSET' },
  { key: 'MPESA', code: '1010', name: 'M-Pesa and Tuma', type: 'ASSET' },
  { key: 'BANK', code: '1020', name: 'Bank', type: 'ASSET' },
  { key: 'RECEIVABLE', code: '1100', name: 'Businesses who owe ZARODA', type: 'ASSET' },
  { key: 'AP', code: '2000', name: 'Suppliers ZARODA owes', type: 'LIABILITY' },
  { key: 'WHT_PAYABLE', code: '2100', name: 'Withholding tax held from agents (owed to KRA)', type: 'LIABILITY' },
  { key: 'VAT_OUTPUT', code: '2110', name: 'VAT owed to KRA', type: 'LIABILITY' },
  { key: 'TITHE_PAYABLE', code: '2200', name: 'Tithe set aside, not yet given', type: 'LIABILITY' },
  { key: 'CAPITAL', code: '3000', name: "Owners' capital", type: 'EQUITY' },
  { key: 'OPENING_BALANCE', code: '3100', name: 'Opening balances', type: 'EQUITY' },
  { key: 'RETAINED_EARNINGS', code: '3200', name: 'Profit kept from earlier years', type: 'EQUITY' },
  { key: 'SUBSCRIPTION_INCOME', code: '4000', name: 'Subscriptions', type: 'INCOME' },
  { key: 'COMMISSION_INCOME', code: '4010', name: 'Commission on online sales and room bookings', type: 'INCOME' },
  { key: 'CONVENIENCE_FEE_INCOME', code: '4020', name: 'Shopper convenience fees', type: 'INCOME' },
  { key: 'RENTAL_PLAN_INCOME', code: '4030', name: 'Rental plan subscriptions', type: 'INCOME' },
  { key: 'COLLECTION_FEE_INCOME', code: '4040', name: 'Rent collection fees', type: 'INCOME' },
  { key: 'ADVERT_INCOME', code: '4050', name: 'House advert fees', type: 'INCOME' },
  { key: 'CONSTRUCTION_PLAN_INCOME', code: '4060', name: 'Construction plans and extra projects', type: 'INCOME' },
  { key: 'SHAMBA_PLAN_INCOME', code: '4065', name: 'Zaroda Shamba plans', type: 'INCOME' },
  { key: 'SMS_INCOME', code: '4070', name: 'SMS bundles', type: 'INCOME' },
  { key: 'PAYOUT_FEE_INCOME', code: '4080', name: 'Wage payout fees', type: 'INCOME' },
  { key: 'SCHOOL_SUBSCRIPTION_INCOME', code: '4090', name: 'Zaroda School subscriptions', type: 'INCOME' },
  { key: 'SCHOOL_RECORDS_INCOME', code: '4091', name: 'Zaroda School professional records wallet', type: 'INCOME' },
  { key: 'BOOKS_INCOME', code: '4100', name: 'Zaroda Books subscriptions', type: 'INCOME' },
  { key: 'SPORTS_INCOME', code: '4110', name: 'Zaroda Sports subscriptions', type: 'INCOME' },
  { key: 'EVENTS_INCOME', code: '4120', name: 'Zaroda Events (KSEF) fair fees', type: 'INCOME' },
  { key: 'OTHER_INCOME', code: '4200', name: 'Other income', type: 'INCOME' },
  { key: 'SALES_COMMISSIONS', code: '6000', name: 'Commission paid to sales agents', type: 'EXPENSE' },
  { key: 'HOSTING', code: '6010', name: 'Hosting and software', type: 'EXPENSE' },
  { key: 'MESSAGING', code: '6020', name: 'SMS, email and messaging', type: 'EXPENSE' },
  { key: 'PAYMENT_CHARGES', code: '6030', name: 'M-Pesa and payment charges', type: 'EXPENSE' },
  { key: 'SALARIES', code: '6040', name: 'Salaries and wages', type: 'EXPENSE' },
  { key: 'MARKETING', code: '6050', name: 'Marketing and advertising', type: 'EXPENSE' },
  { key: 'INCOME_TAX', code: '6800', name: 'Income tax (corporation tax)', type: 'EXPENSE' },
  { key: 'OTHER_EXPENSES', code: '6900', name: 'Other expenses', type: 'EXPENSE' },
] as const satisfies readonly { key: string; code: string; name: string; type: LedgerAccountType }[];

/** The side an account's balance normally sits on: assets and costs are debits, the rest credits. */
export const isDebitNormal = (type: LedgerAccountType) => type === 'ASSET' || type === 'EXPENSE';

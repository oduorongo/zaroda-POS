import { ImportColumn, ImportKind } from './import-kind';

type Row = Record<string, string>;

/** How a kind reads for one business type: its own words and example rows, same columns and checks. */
export interface TypeTemplate {
  label?: string;
  help?: string;
  columnHelp?: Record<string, string>;
  rows: Row[];
}

const product = (
  product_name: string,
  category: string,
  variant_name: string,
  sku: string,
  price: string,
  cost: string,
  quantity_mode: string,
  opening_stock: string,
  school_price = '',
): Row => ({ product_name, category, variant_name, sku, price, cost, quantity_mode, opening_stock, school_price });
const customer = (name: string, phone: string, kra_pin = ''): Row => ({ name, phone, kra_pin });
const supplier = (name: string, phone: string, email: string, kra_pin: string, payment_terms_days: string, notes = ''): Row => ({
  name,
  phone,
  email,
  kra_pin,
  payment_terms_days,
  notes,
});
const bill = (supplier: string, bill_number: string, bill_date: string, due_date: string, amount: string): Row => ({
  supplier,
  bill_number,
  bill_date,
  due_date,
  amount,
});

const RETAIL: Record<string, TypeTemplate> = {
  PRODUCTS: {
    rows: [
      product('Sugar', 'Groceries', '1 kg', 'SUG-1KG', '180', '160', 'COUNT', '50'),
      product('Sugar', 'Groceries', '2 kg', 'SUG-2KG', '350', '315', 'COUNT', '20'),
      product('Cooking oil', 'Groceries', '1 litre', 'OIL-1L', '320', '285', 'COUNT', '24'),
      product('Bar soap', 'Household', '800 g', 'SOAP-800', '160', '135', 'COUNT', '40'),
      product('Rice (loose)', 'Groceries', '', 'RICE-KG', '200', '170', 'WEIGHT', '90'),
    ],
  },
  CUSTOMERS: { rows: [customer('Jane Wanjiru', '0712345678'), customer('Mama Mboga Kondele', '0723456789')] },
  SUPPLIERS: {
    rows: [
      supplier('Uriri Wholesalers Ltd', '0722000111', 'orders@uririwholesalers.co.ke', 'P051234567X', '30'),
      supplier('Kisumu Distributors', '0733000222', '', '', '14', 'Delivers on Tuesdays'),
    ],
  },
  SUPPLIER_BALANCES: { rows: [bill('Uriri Wholesalers Ltd', 'INV-2291', '2026-11-20', '2026-12-20', '18,500')] },
};

const TYPES: Record<string, Record<string, TypeTemplate>> = {
  RETAIL,
  PHARMACY: {
    PRODUCTS: {
      rows: [
        product('Paracetamol 500 mg', 'Pain relief', 'Strip of 10', 'PCM-10', '30', '18', 'COUNT', '200'),
        product('Paracetamol 500 mg', 'Pain relief', 'Box of 100', 'PCM-100', '250', '160', 'COUNT', '15'),
        product('Amoxicillin 250 mg', 'Antibiotics', 'Capsules x 21', 'AMX-21', '180', '110', 'COUNT', '40'),
        product('ORS sachet', 'Rehydration', '', 'ORS-1', '20', '12', 'COUNT', '150'),
      ],
    },
    CUSTOMERS: { rows: [customer('Jane Wanjiru', '0712345678'), customer('St. Mary Clinic', '0723456789', 'P051234567X')] },
    SUPPLIERS: {
      rows: [
        supplier('Kisumu Pharmaceuticals Ltd', '0722000111', 'orders@kisumupharma.co.ke', 'P051234567X', '30'),
        supplier('Medsource Distributors', '0733000222', '', '', '14'),
      ],
    },
  },
  RESTAURANT: {
    PRODUCTS: {
      help: 'Your menu and drinks, and the stock you buy: one row per item. Opening stock is counted into the branch you choose; dishes you cook need no stock.',
      rows: [
        product('Chips', 'Food', 'Regular', 'CHIPS-R', '150', '60', 'COUNT', '0'),
        product('Chicken stew with ugali', 'Food', '', 'CHK-UG', '450', '200', 'COUNT', '0'),
        product('Soda', 'Drinks', '500 ml', 'SODA-500', '80', '50', 'COUNT', '48'),
        product('Bottled water', 'Drinks', '1 litre', 'WATER-1L', '100', '55', 'COUNT', '36'),
        product('Cooking oil', 'Kitchen stock', '20 litres', 'OIL-20L', '0', '5,600', 'COUNT', '2'),
      ],
    },
    CUSTOMERS: { rows: [customer('Jane Wanjiru', '0712345678'), customer('Lakeside Hotel Ltd (catering)', '0723456789', 'P051234567X')] },
    SUPPLIERS: {
      rows: [
        supplier('Kibuye Market Vegetables', '0722000111', '', '', '7', 'Daily vegetables'),
        supplier('Lake Basin Beverages Ltd', '0733000222', 'orders@lbbeverages.co.ke', 'P051234567X', '30'),
      ],
    },
  },
  HOTEL: {
    PRODUCTS: {
      help: 'Food, drinks and items you sell to guests, and the stock you keep: one row per item. Rooms are added under Rooms & housekeeping, not here.',
      rows: [
        product('Breakfast', 'Restaurant', 'Full', 'BRK-FULL', '650', '250', 'COUNT', '0'),
        product('Soda', 'Bar', '500 ml', 'SODA-500', '100', '50', 'COUNT', '48'),
        product('Bottled water', 'Minibar', '500 ml', 'WATER-500', '80', '35', 'COUNT', '60'),
        product('Laundry', 'Services', 'Per piece', 'LAUNDRY', '100', '0', 'COUNT', '0'),
      ],
    },
    CUSTOMERS: { rows: [customer('Jane Wanjiru', '0712345678'), customer('Kisumu County Government', '0723456789', 'P051234567X')] },
    SUPPLIERS: {
      rows: [
        supplier('Lake Basin Beverages Ltd', '0722000111', 'orders@lbbeverages.co.ke', 'P051234567X', '30'),
        supplier('Clean Linen Services', '0733000222', '', '', '14', 'Laundry and towels'),
      ],
    },
  },
  SALON: {
    PRODUCTS: {
      help: 'Your services and the products you sell or use: one row per item. Services need no stock (leave opening_stock 0).',
      rows: [
        product('Haircut', 'Services', 'Men', 'CUT-M', '300', '0', 'COUNT', '0'),
        product('Braiding', 'Services', 'Box braids', 'BRAID-BOX', '2,500', '0', 'COUNT', '0'),
        product('Manicure', 'Services', '', 'MANI', '500', '0', 'COUNT', '0'),
        product('Shampoo', 'Products', '400 ml', 'SHAMP-400', '650', '420', 'COUNT', '12'),
        product('Hair piece (braids)', 'Products', 'Pack', 'BRAIDS-PK', '250', '150', 'COUNT', '30'),
      ],
    },
    CUSTOMERS: { rows: [customer('Jane Wanjiru', '0712345678'), customer('Akinyi Otieno', '0723456789')] },
    SUPPLIERS: { rows: [supplier('Beauty Supplies Kenya Ltd', '0722000111', 'sales@beautysupplies.co.ke', 'P051234567X', '30')] },
  },
  MANUFACTURING: {
    PRODUCTS: {
      help: 'What you make and the raw materials you use: one row per item. Opening stock is counted into the branch you choose.',
      rows: [
        product('White bread', 'Bakery', '400 g', 'BREAD-400', '65', '45', 'COUNT', '40'),
        product('Wheat flour', 'Raw materials', '', 'FLOUR-KG', '0', '95', 'WEIGHT', '200'),
        product('Baking yeast', 'Raw materials', '500 g', 'YEAST-500', '0', '420', 'COUNT', '6'),
        product('Grevillea seedling', 'Tree nursery', 'Pot', 'GREV-POT', '50', '15', 'COUNT', '1,500'),
      ],
    },
    CUSTOMERS: { rows: [customer('Kondele Supermarket', '0712345678', 'P051234567X'), customer('Jane Wanjiru', '0723456789')] },
    SUPPLIERS: {
      rows: [
        supplier('Unga Millers Ltd', '0722000111', 'orders@ungamillers.co.ke', 'P051234567X', '30'),
        supplier('Kisumu Packaging', '0733000222', '', '', '14', 'Bread bags'),
      ],
    },
  },
  SERVICE: {
    PRODUCTS: {
      help: 'Your services and the parts you sell or fit: one row per item. Services need no stock; tick them as services on Products after the import.',
      rows: [
        product('Oil change (labour)', 'Services', '', 'SRV-OIL', '800', '0', 'COUNT', '0'),
        product('Wheel alignment', 'Services', '', 'SRV-ALIGN', '1,500', '0', 'COUNT', '0'),
        product('Engine oil', 'Parts', '4 litres', 'OIL-4L', '3,200', '2,600', 'COUNT', '10'),
        product('Brake pads', 'Parts', 'Front set', 'BRAKE-F', '2,800', '2,000', 'COUNT', '6'),
      ],
    },
    CUSTOMERS: { rows: [customer('Jane Wanjiru', '0712345678'), customer('Lakeside Transport Ltd', '0723456789', 'P051234567X')] },
    SUPPLIERS: { rows: [supplier('Kisumu Auto Spares Ltd', '0722000111', 'sales@kisumuautospares.co.ke', 'P051234567X', '30')] },
  },
  SCHOOL_SUPPLIER: {
    PRODUCTS: {
      rows: [
        product('Exercise book', 'Stationery', '96 pages', 'EXB-96', '60', '42', 'COUNT', '1,200', '55'),
        product('Exercise book', 'Stationery', '200 pages', 'EXB-200', '110', '80', 'COUNT', '600', '100'),
        product('Chalk', 'Stationery', 'Box of 100', 'CHALK-100', '250', '170', 'COUNT', '80', '230'),
        product('Maize flour', 'Foodstuff', '2 kg', 'UNGA-2KG', '160', '140', 'COUNT', '300'),
      ],
      columnHelp: {
        price: 'Your counter (walk-in) price in KES.',
        school_price: 'What schools pay, before VAT. Leave it empty if schools pay the counter price. A row with a school price goes on your school price list.',
      },
    },
    CUSTOMERS: {
      help: 'Walk-in customers who buy at your counter: one row per customer. Schools are added on the Schools page, not here.',
      rows: [customer('Jane Wanjiru', '0712345678'), customer('Otieno Bookshop', '0723456789', 'P051234567X')],
    },
    SUPPLIERS: {
      rows: [
        supplier('Kenya Literature Bureau', '0722000111', 'sales@klb.co.ke', 'P051234567X', '60'),
        supplier('Uriri Wholesalers Ltd', '0733000222', '', '', '30'),
      ],
    },
  },
  UNIFORM_MAKER: {
    PRODUCTS: {
      help: 'Uniform pieces you sell and the materials tailors use: one row per item or size. Opening stock is counted into the branch you choose.',
      rows: [
        product('School sweater', 'Uniforms', 'Size 28', 'SWT-28', '1,200', '800', 'COUNT', '40', '1,100'),
        product('School sweater', 'Uniforms', 'Size 32', 'SWT-32', '1,350', '900', 'COUNT', '30', '1,250'),
        product('Shirt', 'Uniforms', 'Size 14', 'SHIRT-14', '550', '350', 'COUNT', '60'),
        product('Grey suiting fabric', 'Materials', '', 'FAB-GREY', '0', '450', 'WEIGHT', '120'),
      ],
    },
    CUSTOMERS: {
      help: 'Parents and walk-in customers: one row per customer. Schools are added on the Schools page, not here.',
      rows: [customer('Jane Wanjiru', '0712345678'), customer('Otieno Ouma', '0723456789')],
    },
    SUPPLIERS: { rows: [supplier('Rivatex East Africa Ltd', '0722000111', 'sales@rivatex.co.ke', 'P051234567X', '30')] },
  },
  CONSTRUCTION: {
    PRODUCTS: {
      label: 'Materials and opening stock',
      help: 'Materials you keep in the store or yard: one row per material or size. Opening stock is counted into the branch you choose.',
      columnHelp: { product_name: 'The material. Rows with the same name become sizes of one material.' },
      rows: [
        product('Cement', 'Cement', '50 kg bag', 'CEM-50', '0', '780', 'COUNT', '200'),
        product('Steel bar Y12', 'Steel', '12 m', 'Y12-12M', '0', '1,150', 'COUNT', '150'),
        product('Ballast', 'Aggregates', 'Tonne', 'BALLAST-T', '0', '2,400', 'WEIGHT', '30'),
        product('Machine-cut stone', 'Walling', '9 x 9 inch', 'STONE-9', '0', '65', 'COUNT', '4,000'),
      ],
    },
    CUSTOMERS: {
      label: 'Clients',
      help: 'The people and companies you build for: one row per client.',
      columnHelp: { name: 'Client or company name.' },
      rows: [customer('Kisumu County Government', '0712345678', 'P051234567X'), customer('Lakeview Apartments Ltd', '0723456789', 'P052345678Y')],
    },
    SUPPLIERS: {
      rows: [
        supplier('Bamburi Cement Stockist Kisumu', '0722000111', 'orders@cementkisumu.co.ke', 'P051234567X', '30'),
        supplier('Lake Basin Hardware Ltd', '0733000222', '', '', '30', 'Steel and nails'),
        supplier('Otieno Plant Hire', '0744000333', '', '', '14', 'Excavator and roller hire'),
      ],
    },
    SUPPLIER_BALANCES: { rows: [bill('Lake Basin Hardware Ltd', 'INV-8812', '2026-11-20', '2026-12-20', '245,000')] },
  },
  FARM: {
    PRODUCTS: {
      label: 'Farm products and opening stock',
      help: 'What the farm produces to sell (milk, eggs, harvests): one row per product or pack. Opening stock is counted into the farm you choose. Seed, fertiliser, drugs and bought feed go under Farm inputs.',
      columnHelp: { product_name: 'The farm product. Rows with the same name become packs of one product.' },
      rows: [
        product('Fresh milk', 'Dairy', '', 'MILK-L', '60', '35', 'WEIGHT', '40'),
        product('Eggs', 'Poultry', 'Tray of 30', 'EGG-TRAY', '450', '330', 'COUNT', '25'),
        product('Maize', 'Crops', '90 kg bag', 'MAIZE-90', '4,500', '3,000', 'COUNT', '12'),
        product('Kienyeji chicken', 'Poultry', 'Live bird', 'KIENYEJI', '900', '600', 'COUNT', '30'),
      ],
    },
    CUSTOMERS: {
      label: 'Buyers',
      help: 'The co-op, hotels, schools and people who buy from the farm: one row per buyer.',
      columnHelp: { name: 'Buyer or company name.' },
      rows: [customer('Uriri Dairy Co-operative', '0712345678', 'P051234567X'), customer('Lakeside Hotel Ltd', '0723456789'), customer('Jane Wanjiru', '0734567890')],
    },
    SUPPLIERS: {
      rows: [
        supplier('Kisumu Agrovet', '0722000111', 'sales@kisumuagrovet.co.ke', 'P051234567X', '30', 'Drugs, seed and fertiliser'),
        supplier('Unga Feeds Ltd', '0733000222', '', '', '30', 'Dairy meal and layers mash'),
      ],
    },
    SUPPLIER_BALANCES: { rows: [bill('Kisumu Agrovet', 'INV-4410', '2026-11-20', '2026-12-20', '32,000')] },
  },
  RENTAL: {
    SUPPLIERS: {
      help: 'Plumbers, electricians, cleaners and shops you pay for your properties: one row per supplier.',
      rows: [
        supplier('Otieno Plumbing Works', '0722000111', '', '', '7', 'Plumbing repairs'),
        supplier('Kisumu Hardware Ltd', '0733000222', 'sales@kisumuhardware.co.ke', 'P051234567X', '30'),
        supplier('Sparkle Cleaners', '0744000333', '', '', '14', 'Common areas, monthly'),
      ],
    },
    SUPPLIER_BALANCES: { rows: [bill('Kisumu Hardware Ltd', 'INV-3120', '2026-11-20', '2026-12-20', '12,400')] },
  },
};

/** The kind as one business type sees it: its own label, help and column help, and example rows for the template. */
export function forType(
  kind: Pick<ImportKind, 'kind' | 'label' | 'help' | 'columns'>,
  industryType: string,
): { label: string; help: string; columns: ImportColumn[]; rows: string[][] } {
  const t = (TYPES[industryType] ?? RETAIL)[kind.kind] ?? RETAIL[kind.kind];
  const columns = kind.columns
    .filter((c) => !c.forTypes || c.forTypes.includes(industryType))
    .map((c) => ({ ...c, help: t?.columnHelp?.[c.name] ?? c.help }));
  const rows = t?.rows.length ? t.rows : [Object.fromEntries(kind.columns.map((c) => [c.name, c.example ?? '']))];
  return {
    label: t?.label ?? kind.label,
    help: t?.help ?? kind.help,
    columns,
    rows: rows.map((r) => columns.map((c) => r[c.name] ?? '')),
  };
}

// Seed dataset from docs/db.md §5 — "existing" customers & products (brief §6),
// chosen to cover every edge case (low stock, backorder, single-currency prices,
// odd-cent rounding, category/global/expired coupons, country ≠ currency region).

import type { Currency, DeliveryCountry, ProductCategory } from '@fena/domain';

export const DEMO_PASSWORD = 'Password123!';

export type SeedCoupon = {
  readonly code: string;
  readonly discountPercentage: number;
  readonly category: ProductCategory;
  readonly expired: boolean;
};

export type SeedCustomer = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly deliveryCountry: DeliveryCountry;
  readonly orderCurrency: Currency;
  readonly completedOrdersCount: number;
  readonly abandonedOrdersCount: number;
  readonly discountCoupons: readonly SeedCoupon[];
};

export type SeedProduct = {
  readonly id: string;
  readonly name: string;
  readonly shortDescription: string;
  readonly inStock: number;
  readonly allowSellingWhenOutOfStock: boolean;
  readonly category: ProductCategory;
  readonly priceList: { readonly gbpMinor?: number; readonly eurMinor?: number };
};

const coupon = (
  code: string,
  discountPercentage: number,
  category: ProductCategory,
  expired = false,
): SeedCoupon => ({ code, discountPercentage, category, expired });

export const seedCustomers: readonly SeedCustomer[] = [
  {
    id: 'cus_alice',
    name: 'Alice Morgan',
    email: 'alice@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
    completedOrdersCount: 3,
    abandonedOrdersCount: 1,
    discountCoupons: [
      coupon('WELCOME10', 10, null),
      coupon('FURN20', 20, 'furniture'),
      coupon('OLD15', 15, null, true),
    ],
  },
  {
    id: 'cus_liam',
    name: "Liam O'Brien",
    email: 'liam@example.ie',
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
    completedOrdersCount: 1,
    abandonedOrdersCount: 0,
    discountCoupons: [coupon('ELEC15', 15, 'electronics'), coupon('IRL5', 5, null)],
  },
  {
    id: 'cus_sophie',
    name: 'Sophie Turner',
    email: 'sophie@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'EUR',
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    discountCoupons: [coupon('SAVE25', 25, null)],
  },
  {
    id: 'cus_ciara',
    name: 'Ciara Walsh',
    email: 'ciara@example.ie',
    deliveryCountry: 'IE',
    orderCurrency: 'GBP',
    completedOrdersCount: 2,
    abandonedOrdersCount: 0,
    discountCoupons: [],
  },
  {
    id: 'cus_james',
    name: 'James Patel',
    email: 'james@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
    completedOrdersCount: 0,
    abandonedOrdersCount: 3,
    discountCoupons: [coupon('XMAS30', 30, null, true)],
  },
  {
    id: 'cus_niamh',
    name: 'Niamh Kelly',
    email: 'niamh@example.ie',
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
    completedOrdersCount: 5,
    abandonedOrdersCount: 1,
    discountCoupons: [coupon('FURN50', 50, 'furniture'), coupon('ELEC10', 10, 'electronics')],
  },
  {
    id: 'cus_oliver',
    name: 'Oliver Smith',
    email: 'oliver@example.com',
    deliveryCountry: 'GB',
    orderCurrency: 'GBP',
    completedOrdersCount: 12,
    abandonedOrdersCount: 2,
    discountCoupons: [coupon('VIP40', 40, null)],
  },
  {
    id: 'cus_emma',
    name: 'Emma Byrne',
    email: 'emma@example.ie',
    deliveryCountry: 'IE',
    orderCurrency: 'EUR',
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    discountCoupons: [],
  },
];

const product = (
  id: string,
  name: string,
  shortDescription: string,
  category: ProductCategory,
  inStock: number,
  allowSellingWhenOutOfStock: boolean,
  gbpMinor: number | undefined,
  eurMinor: number | undefined,
): SeedProduct => ({
  id,
  name,
  shortDescription,
  category,
  inStock,
  allowSellingWhenOutOfStock,
  priceList: {
    ...(gbpMinor === undefined ? {} : { gbpMinor }),
    ...(eurMinor === undefined ? {} : { eurMinor }),
  },
});

const F = 'furniture';
const E = 'electronics';

export const seedProducts: readonly SeedProduct[] = [
  product(
    'prd_oak_sofa',
    'Oak Frame Sofa',
    'Three-seater sofa with a solid oak frame and linen cushions.',
    F,
    6,
    false,
    50000,
    58000,
  ),
  product(
    'prd_walnut_table',
    'Walnut Dining Table',
    'Six-seat dining table in oiled American walnut.',
    F,
    3,
    false,
    89900,
    104900,
  ),
  product(
    'prd_linen_chair',
    'Linen Accent Chair',
    'Made to order — ships in 4–6 weeks.',
    F,
    0,
    true,
    24900,
    28900,
  ),
  product(
    'prd_bookshelf',
    'Modular Bookshelf',
    'Stackable ash shelving units.',
    F,
    0,
    false,
    15900,
    18500,
  ),
  product(
    'prd_desk',
    'Standing Desk',
    'Dual-motor height-adjustable desk.',
    F,
    12,
    false,
    39900,
    undefined,
  ),
  product(
    'prd_bed_frame',
    'Ash Bed Frame',
    'King-size bed frame in solid ash.',
    F,
    4,
    false,
    undefined,
    64900,
  ),
  product(
    'prd_floor_lamp',
    'Arc Floor Lamp',
    'Brushed brass arc lamp with marble base.',
    F,
    25,
    false,
    8900,
    10400,
  ),
  product(
    'prd_headphones',
    'Studio Headphones',
    'Closed-back over-ear headphones.',
    E,
    40,
    false,
    12000,
    13900,
  ),
  product(
    'prd_speaker',
    'Bookshelf Speaker Pair',
    'Passive two-way speakers, walnut veneer.',
    E,
    2,
    false,
    29900,
    34900,
  ),
  product(
    'prd_monitor',
    '27" 4K Monitor',
    'IPS panel, USB-C 90 W power delivery.',
    E,
    9,
    false,
    34900,
    39900,
  ),
  product(
    'prd_keyboard',
    'Mechanical Keyboard',
    'Hot-swappable switches — backorders welcome.',
    E,
    0,
    true,
    14900,
    16900,
  ),
  product(
    'prd_webcam',
    '4K Webcam',
    'Autofocus webcam with privacy shutter.',
    E,
    0,
    false,
    9900,
    11500,
  ),
  product(
    'prd_router',
    'Mesh Wi-Fi Router',
    'Tri-band Wi-Fi 7 mesh system.',
    E,
    15,
    false,
    undefined,
    22900,
  ),
  product(
    'prd_ebook',
    'E-Reader',
    '7" glare-free display, waterproof.',
    E,
    7,
    false,
    11999,
    undefined,
  ),
  product(
    'prd_charger',
    '65W USB-C Charger',
    'GaN charger with two USB-C ports.',
    E,
    120,
    false,
    3999,
    4599,
  ),
  product('prd_mug', 'Stoneware Mug', 'Hand-glazed 350 ml mug.', null, 60, false, 1499, 1799),
  product(
    'prd_candle',
    'Cedar Scented Candle',
    'Soy wax candle, 40-hour burn.',
    null,
    1,
    false,
    2199,
    2499,
  ),
  product(
    'prd_throw',
    'Wool Throw Blanket',
    'Merino wool throw, 130 × 170 cm.',
    null,
    8,
    false,
    6900,
    7900,
  ),
  product(
    'prd_giftcard',
    'Gift Wrap Service',
    'Recycled paper wrapping and a handwritten card.',
    null,
    0,
    true,
    499,
    599,
  ),
  product(
    'prd_notebook',
    'Dot-Grid Notebook',
    'A5, 160 pages, lay-flat binding.',
    null,
    30,
    false,
    1999,
    2299,
  ),
];

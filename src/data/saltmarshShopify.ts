/** Mock of Saltmarsh's Shopify store (SDD §6.2). 31 variants, 2 locations. */

export type LocationId = 'studio' | 'popup';
export interface ShopifyLocation { id: LocationId; name: string }
export interface ShopifyVariant {
  key: string;                    // stable id, independent of SKU
  productTitle: string;
  productType: string;            // 'bundle' drives bundle detection
  options: Record<string, string>;
  size?: string;                  // option or fixed product size
  sku: string | null;             // null = missing in Shopify
  skuAfterFix?: string;           // what the SKU becomes after the supplier adds it (Re-check)
  price: number;                  // Shopify price = retail
  costPerItem?: number;           // brand's own cost: never used as Coastline's cost
  inventory: Record<LocationId, number>;
}

export const LOCATIONS: ShopifyLocation[] = [
  { id: 'studio', name: 'Studio (Portland, ME)' },
  { id: 'popup', name: 'Pop-up shop' },
];

export const SCENTS: Record<string, string> = {
  SSD: 'Sea Salt & Driftwood', FC: 'Fig & Cedar', MG: 'Marsh Grass',
  BAY: 'Bayberry', LT: 'Low Tide', BR: 'Beach Rose',
};

const v = (x: Omit<ShopifyVariant, 'inventory'> & { studio: number; popup?: number }): ShopifyVariant => {
  const { studio, popup = 0, ...rest } = x;
  return { ...rest, inventory: { studio, popup } };
};

const jarQty: Record<string, number> = { 'SSD-08': 34, 'SSD-16': 20, 'FC-08': 6, 'FC-16': 0, 'MG-08': 28, 'MG-16': 15 };
const tinQty: Record<string, number> = { SSD: 60, FC: 45, MG: 8 };

export const SALTMARSH_CATALOG: ShopifyVariant[] = [
  // Classic Jar Candle: 3 scents × 2 sizes
  ...(['SSD', 'FC', 'MG'] as const).flatMap((sc) =>
    (['08', '16'] as const).map((sz) => v({
      key: `jar-${sc}-${sz}`.toLowerCase(), productTitle: 'Classic Jar Candle', productType: 'candle',
      options: { Scent: SCENTS[sc]!, Size: sz === '08' ? '8 oz' : '16 oz' }, size: sz === '08' ? '8 oz' : '16 oz',
      sku: `SMC-JAR-${sc}-${sz}`, price: sz === '08' ? 24 : 38, costPerItem: sz === '08' ? 7.2 : 11.4,
      studio: jarQty[`${sc}-${sz}`]!,
    })),
  ),
  // Travel Tin
  ...(['SSD', 'FC', 'MG'] as const).map((sc) => v({
    key: `tin-${sc}`.toLowerCase(), productTitle: 'Travel Tin', productType: 'candle',
    options: { Scent: SCENTS[sc]! }, size: '4 oz', sku: `SMC-TIN-${sc}`, price: 14, costPerItem: 4.2,
    studio: tinQty[sc]!, popup: 5,
  })),
  // Reed Diffuser: made to order
  ...(['SSD', 'FC', 'MG', 'BAY', 'LT', 'BR'] as const).map((sc) => v({
    key: `rd-${sc}`.toLowerCase(), productTitle: 'Reed Diffuser', productType: 'home fragrance',
    options: { Scent: SCENTS[sc]! }, size: '100 ml', sku: `SMC-RD-${sc}`, price: 32, studio: 0,
  })),
  // Custom Label Candle: made to order, personalized
  ...(['SSD', 'FC', 'MG', 'BAY'] as const).flatMap((sc) =>
    (['C', 'S'] as const).map((lb) => v({
      key: `cl-${sc}-${lb}`.toLowerCase(), productTitle: 'Custom Label Candle', productType: 'candle',
      options: { Scent: SCENTS[sc]!, Label: lb === 'C' ? 'Classic' : 'Script' }, size: '8 oz',
      sku: `SMC-CL-${sc}-${lb}`, price: 34, costPerItem: 10.2, studio: 0,
    })),
  ),
  // Gift sets (bundles)
  ...([['CLS', 'Classic Trio'], ['SSD', 'Sea Salt Trio'], ['FC', 'Fig Trio']] as const).map(([code, name]) => v({
    key: `gs3-${code}`.toLowerCase(), productTitle: 'Holiday Gift Set (3 tins)', productType: 'bundle',
    options: { Set: name }, sku: `SMC-GS3-${code}`, price: 36, studio: 0,
  })),
  ...([['CLS', 'Classic Duo'], ['MG', 'Marsh Duo'], ['SSD', 'Driftwood Duo']] as const).map(([code, name]) => v({
    key: `gs2-${code}`.toLowerCase(), productTitle: 'Holiday Gift Set (2 jars)', productType: 'bundle',
    options: { Set: name }, sku: null, skuAfterFix: `SMC-GS2-${code}`, price: 44, studio: 0,
  })),
  v({ key: 'acc-trim', productTitle: 'Wick Trimmer', productType: 'accessory', options: {}, sku: 'SMC-ACC-TRIM', price: 12, studio: 40 }),
  v({ key: 'acc-snuf', productTitle: 'Candle Snuffer', productType: 'accessory', options: {}, sku: 'SMC-ACC-SNUF', price: 12, studio: 25 }),
];

export function variantLabel(x: ShopifyVariant): string {
  const opts = Object.values(x.options);
  return opts.length ? `${x.productTitle} · ${opts.join(' / ')}` : x.productTitle;
}

/** SKU as Flxpoint would see it now */
export function effectiveSku(x: ShopifyVariant, skusFixed: boolean): string | null {
  return x.sku ?? (skusFixed ? x.skuAfterFix ?? null : null);
}

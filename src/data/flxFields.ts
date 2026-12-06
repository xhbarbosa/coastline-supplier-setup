import type { FlxField } from '../store/types';

export interface FieldDef {
  id: FlxField;
  label: string;           // plain words
  flx: string;             // Flxpoint field name
  job: string;             // job it feeds
  assumption?: string;     // not confirmed in Flxpoint docs
  help?: string;
}

const PRIMARY = 'Get Inventory [Primary]';
const SECONDARY = 'Get Inventory [Secondary]';

/** SDD §2: Flxpoint CSV field names (Primary/Secondary). */
export const FLX_FIELDS: FieldDef[] = [
  { id: 'sku', label: 'SKU (your product code)', flx: 'SKU', job: `${PRIMARY} + ${SECONDARY}`, help: 'SKU = the unique code you use for each product. Orders use it too.' },
  { id: 'parentSku', label: 'Product group', flx: 'Parent SKU', job: PRIMARY, help: 'Groups variants (colors, sizes) under one product.' },
  { id: 'title', label: 'Product name', flx: 'Title', job: PRIMARY },
  { id: 'brand', label: 'Brand', flx: 'Brand', job: PRIMARY },
  { id: 'description', label: 'Long description', flx: 'Description', job: PRIMARY },
  { id: 'category', label: 'Category', flx: 'Category 1', job: PRIMARY },
  { id: 'cost', label: 'Wholesale price (what Coastline pays you)', flx: 'Cost', job: SECONDARY, help: 'What Coastline pays you for each unit, not the price shoppers see.' },
  { id: 'msrp', label: 'Retail price (MSRP)', flx: 'MSRP', job: SECONDARY, help: "The price you suggest stores sell it for (manufacturer's suggested retail price)." },
  { id: 'map', label: 'Minimum advertised price (MAP)', flx: 'MAP', job: SECONDARY, help: 'The lowest price a store is allowed to advertise your product at. Blank if you have no such rule.' },
  { id: 'quantity', label: 'Stock on hand', flx: 'Quantity', job: SECONDARY },
  { id: 'upc', label: 'UPC barcode', flx: 'UPC', job: PRIMARY, assumption: 'UPC (assumed field name): not in Flxpoint\'s CSV field tables.' },
  { id: 'mpn', label: 'Manufacturer part number', flx: 'MPN', job: PRIMARY, assumption: 'MPN (assumed field name).' },
  { id: 'weight', label: 'Weight (lb)', flx: 'Weight', job: SECONDARY },
  { id: 'image', label: 'Image link', flx: 'Image URL', job: PRIMARY, assumption: 'Image field name assumed.' },
  { id: 'optionColor', label: 'Color', flx: 'Option: Color', job: PRIMARY, assumption: 'Variant option naming assumed.' },
  { id: 'optionSize', label: 'Size', flx: 'Option: Size', job: PRIMARY, assumption: 'Variant option naming assumed.' },
  { id: 'status', label: 'Status (active / discontinued / backorder)', flx: 'Status → rules', job: 'Stock rules', help: 'Used to hide discontinued items and keep restock dates.' },
  { id: 'lastUpdated', label: 'Last updated date', flx: 'Last Updated → duplicates', job: 'Duplicate check', help: 'Used to keep the newest row when a SKU repeats.' },
];

export const FIELD = Object.fromEntries(FLX_FIELDS.map((f) => [f.id, f])) as Record<FlxField, FieldDef>;

/** Header synonyms → field, with a confidence (rule-based stand-in for a language model). */
export const SYNONYMS: { re: RegExp; field: FlxField; confidence: number }[] = [
  { re: /^(item\s*#|item\s*(no\.?|number|code)|sku|product\s*code|part\s*#)$/i, field: 'sku', confidence: 0.95 },
  { re: /^parent/i, field: 'parentSku', confidence: 0.85 },
  { re: /^(mfr|manufacturer)\b.*(part|#)|^mpn$/i, field: 'mpn', confidence: 0.85 },
  { re: /^brand$/i, field: 'brand', confidence: 0.98 },
  { re: /^(title|product\s*name|name|description)$/i, field: 'title', confidence: 0.9 },
  { re: /^(your\s*cost|cost|wholesale|dealer\s*price|net\s*price)$/i, field: 'cost', confidence: 0.9 },
  { re: /^(msrp|retail|suggested\s*retail|list\s*price)$/i, field: 'msrp', confidence: 0.98 },
  { re: /^map$/i, field: 'map', confidence: 0.98 },
  { re: /^(qty|quantity|on\s*hand|stock)\b|avail/i, field: 'quantity', confidence: 0.9 },
  { re: /^(upc|gtin|ean|barcode)$/i, field: 'upc', confidence: 0.98 },
  { re: /^(wt|weight)\b/i, field: 'weight', confidence: 0.85 },
  { re: /image|photo|img/i, field: 'image', confidence: 0.95 },
  { re: /^colou?r$/i, field: 'optionColor', confidence: 0.9 },
  { re: /^size$/i, field: 'optionSize', confidence: 0.9 },
  { re: /status/i, field: 'status', confidence: 0.55 },
  { re: /updated|modified|date/i, field: 'lastUpdated', confidence: 0.5 },
  { re: /categor/i, field: 'category', confidence: 0.8 },
];

export const AUTO_CONFIDENCE = 0.7;

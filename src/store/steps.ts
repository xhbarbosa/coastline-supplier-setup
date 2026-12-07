import type { BusinessItem, GroupId, Method, Requirements, StepId } from './types';

export interface StepMeta { id: StepId; group: GroupId; title: string }

export const GROUPS: { id: GroupId; title: string }[] = [
  { id: 'connect', title: 'Connect' },
  { id: 'products', title: 'Products & prices' },
  { id: 'orders', title: 'Orders & tracking' },
  { id: 'shipping', title: 'Shipping & rules' },
  { id: 'review', title: 'Review' },
];

export const STEP_ORDER: StepId[] = [
  'welcome', 'method', 'connect', 'skuCheck',
  'price', 'questions', 'mapping',
  'orders', 'shipping', 'review',
];

const BASE: Record<StepId, Omit<StepMeta, 'id'>> = {
  welcome: { group: 'connect', title: 'Welcome' },
  method: { group: 'connect', title: 'Where do your products live today?' },
  connect: { group: 'connect', title: 'Connect' },
  skuCheck: { group: 'connect', title: 'Check your products' },
  price: { group: 'products', title: 'Your price to Coastline' },
  questions: { group: 'products', title: 'A few questions about your products' },
  // Dec 6: Match columns + Fix issues + Stock rules merged into one spreadsheet-style screen
  mapping: { group: 'products', title: 'Review your products' },
  orders: { group: 'orders', title: 'Orders & tracking' },
  shipping: { group: 'shipping', title: 'Shipping & selling rules' },
  review: { group: 'review', title: 'Review & submit' },
};

const CONNECT_TITLE: Partial<Record<Method, { title: string }>> = {
  shopify: { title: 'Connect your store' },
  ftp_theirs: { title: 'Connect your file' },
  ftp_hosted: { title: 'Connect your file' },
  upload: { title: 'Connect your file' },
  edi: { title: 'Set up EDI' },
  api: { title: 'Set up the API' },
  mixed: { title: 'Set up a mix' },
};

export function stepMeta(id: StepId, method?: Method): StepMeta {
  const base = { id, ...BASE[id] };
  if (id === 'connect' && method && CONNECT_TITLE[method]) return { ...base, ...CONNECT_TITLE[method]! };
  return base;
}

export const BUSINESS_ITEMS: { id: BusinessItem; label: string; plain: string }[] = [
  { id: 'terms', label: 'Payment terms', plain: 'payment terms' },
  { id: 'w9', label: 'W-9', plain: 'a W-9' },
  { id: 'returns', label: 'Returns policy', plain: 'your returns policy' },
];

/** The business documents this invite asks for (none when the section is off). */
export function businessItemsOf(r: Requirements): BusinessItem[] {
  if (!r.businessDocs) return [];
  return r.businessItems ?? BUSINESS_ITEMS.map((b) => b.id);
}

export function isFileMethod(m?: Method) {
  return m === 'ftp_theirs' || m === 'ftp_hosted' || m === 'upload';
}
export function isPlaceholderMethod(m?: Method) {
  return m === 'api' || m === 'edi' || m === 'mixed';
}

/** SDD §5.2 / §8.5 */
export function visibleStepIds(method?: Method): StepId[] {
  if (!method) return ['welcome', 'method', 'connect', 'orders', 'shipping', 'review'];
  if (isPlaceholderMethod(method)) return ['welcome', 'method', 'connect', 'review'];
  if (method === 'shopify') return STEP_ORDER.filter((s) => s !== 'mapping');
  return STEP_ORDER.filter((s) => !['skuCheck', 'price', 'questions'].includes(s));
}

export const METHOD_LABEL: Record<Method, string> = {
  shopify: 'Shopify',
  ftp_theirs: 'SFTP (their server)',
  ftp_hosted: 'SFTP (hosted)',
  upload: 'Spreadsheet upload',
  api: 'API',
  edi: 'EDI',
  mixed: 'Mixed',
};

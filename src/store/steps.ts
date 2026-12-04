import type { GroupId, Method, StepId } from './types';

export interface StepMeta { id: StepId; group: GroupId; title: string; est: number }

export const GROUPS: { id: GroupId; title: string }[] = [
  { id: 'connect', title: 'Connect' },
  { id: 'products', title: 'Products & prices' },
  { id: 'orders', title: 'Orders & tracking' },
  { id: 'shipping', title: 'Shipping & rules' },
  { id: 'review', title: 'Review' },
];

export const STEP_ORDER: StepId[] = [
  'welcome', 'team', 'method', 'connect', 'skuCheck',
  'price', 'questions', 'mapping', 'issues', 'stockRules',
  'orders', 'shipping', 'review',
];

const BASE: Record<StepId, Omit<StepMeta, 'id'>> = {
  welcome: { group: 'connect', title: 'Welcome', est: 1 },
  team: { group: 'connect', title: 'Your team (optional)', est: 1 },
  method: { group: 'connect', title: 'Where do your products live today?', est: 1 },
  connect: { group: 'connect', title: 'Connect', est: 3 },
  skuCheck: { group: 'connect', title: 'Check your products', est: 1 },
  price: { group: 'products', title: 'Your price to Coastline', est: 2 },
  questions: { group: 'products', title: 'A few questions about your products', est: 2 },
  mapping: { group: 'products', title: 'Match your columns', est: 2 },
  issues: { group: 'products', title: 'Fix issues', est: 3 },
  stockRules: { group: 'products', title: 'Stock rules', est: 1 },
  orders: { group: 'orders', title: 'Orders & tracking', est: 2 },
  shipping: { group: 'shipping', title: 'Shipping & selling rules', est: 2 },
  review: { group: 'review', title: 'Review & submit', est: 1 },
};

const CONNECT_TITLE: Partial<Record<Method, { title: string; est: number }>> = {
  shopify: { title: 'Connect your store', est: 2 },
  ftp_theirs: { title: 'Connect your file', est: 4 },
  ftp_hosted: { title: 'Connect your file', est: 4 },
  upload: { title: 'Connect your file', est: 3 },
  edi: { title: 'Set up EDI', est: 4 },
  api: { title: 'Set up the API', est: 2 },
  mixed: { title: 'Set up a mix', est: 3 },
};

export function stepMeta(id: StepId, method?: Method): StepMeta {
  const base = { id, ...BASE[id] };
  if (id === 'connect' && method && CONNECT_TITLE[method]) return { ...base, ...CONNECT_TITLE[method]! };
  return base;
}

export function isFileMethod(m?: Method) {
  return m === 'ftp_theirs' || m === 'ftp_hosted' || m === 'upload';
}
export function isPlaceholderMethod(m?: Method) {
  return m === 'api' || m === 'edi' || m === 'mixed';
}

/** SDD §5.2 / §8.5 */
export function visibleStepIds(method?: Method): StepId[] {
  if (!method) return ['welcome', 'team', 'method', 'connect', 'orders', 'shipping', 'review'];
  if (isPlaceholderMethod(method)) return ['welcome', 'team', 'method', 'connect', 'review'];
  if (method === 'shopify') return STEP_ORDER.filter((s) => !['mapping', 'issues', 'stockRules'].includes(s));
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

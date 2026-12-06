import { DAY, HOUR, MIN, SEED_NOW } from '../lib/time';
import { STEP_ORDER, stepMeta, visibleStepIds } from './steps';
import type {
  AppState, Method, Party, Product, Requirements, StepId, StepState, StepStatus, Supplier,
} from './types';

const now = SEED_NOW;

export const DANA: Party = { name: 'Dana Ruiz', email: 'dana@coastline-example.com', title: 'Ops Manager', kind: 'retailer' };

export const DEFAULT_REQUIREMENTS: Requirements = {
  requiredFields: ['sku', 'title', 'cost', 'quantity', 'msrp'],
  minUpdateFrequency: 'daily',
  maxHandlingDays: 3,
  trackingRequired: true,
  mapPolicyRequired: true,
  madeToOrder: { allowed: true, maxLeadDays: 7 },
  businessDocs: false,
};
const WITH_UPC: Requirements = { ...DEFAULT_REQUIREMENTS, requiredFields: [...DEFAULT_REQUIREMENTS.requiredFields, 'upc'] };

const p = (name: string, email: string, title: string, kind: Party['kind'] = 'supplier'): Party => ({ name, email, title, kind });

/** Build all 13 step states; `status` decides per step (visible ones), hidden ones stay todo. */
function buildSteps(owner: Party, method: Method | undefined, status: (id: StepId) => StepStatus): StepState[] {
  const visible = visibleStepIds(method);
  return STEP_ORDER.map((id) => ({
    id,
    group: stepMeta(id).group,
    status: visible.includes(id) ? status(id) : 'todo',
    owner,
    activeMs: 0,
  }));
}

// ---------- Saltmarsh ----------
const jenna = p('Jenna Morales', 'jenna@saltmarsh-example.com', 'Owner');
const theo = p('Theo Morales', 'theo@saltmarsh-example.com', 'Website', 'teammate');

const saltmarsh: Supplier = {
  id: 'saltmarsh', name: 'Saltmarsh Candle Co.', initials: 'SC', color: '#B45309',
  persona: 'small_brand',
  contacts: {},
  teammates: [theo],
  primary: jenna, requirements: DEFAULT_REQUIREMENTS,
  inviteNote: 'So excited to carry your candles! This replaces our email back-and-forth.',
  stage: 'invited',
  steps: buildSteps(jenna, undefined, () => 'todo'),
  mapping: [], issues: [], products: [],
  timeline: [
    { at: now - 1 * HOUR, who: 'Dana Ruiz', text: 'Invited Saltmarsh Candle Co. (Jenna Morales)' },
  ],
  lastActivityAt: now - 1 * HOUR, nudges: [],
  invitedAt: now - 1 * HOUR,
};

// ---------- Ridgeline ----------
const paula = p('Paula Grant', 'paula@ridgeline-example.com', 'Sales');
const marcus = p('Marcus Lee', 'marcus@ridgeline-example.com', 'IT', 'teammate');

const ridgelineSteps = buildSteps(paula, 'ftp_theirs', (id) =>
  ['welcome', 'team', 'method'].includes(id) ? 'done' : id === 'connect' ? 'in_progress' : 'todo',
).map((s) =>
  s.id === 'connect'
    ? { ...s, owner: marcus, handOff: { to: marcus, at: now - 1 * DAY, expiresAt: now + 6 * DAY, note: "Can you connect our SFTP? I don't have the server details." } }
    : s,
);

const ridgeline: Supplier = {
  id: 'ridgeline', name: 'Ridgeline Distribution', initials: 'RD', color: '#4D7C0F',
  persona: 'mid_distributor',
  contacts: { catalog: marcus, orders: paula, shipping: paula, billing: paula },
  teammates: [marcus],
  primary: paula, requirements: WITH_UPC,
  inviteNote: 'Looking forward to adding your outdoor lines. Your daily file should plug right in.',
  stage: 'in_progress',
  steps: ridgelineSteps,
  connection: {
    method: 'ftp_theirs',
    ftp: {
      hostedByFlx: false, host: 'sftp.ridgeline-example.com', port: 22, username: 'flx_coastline',
      password: 'demo-password', auth: 'password', folder: '/inventory', pattern: 'inventory_*.csv',
    },
    inventoryFrequency: 'daily',
  },
  mapping: [], issues: [], products: [],
  timeline: [
    { at: now - 3 * DAY, who: 'Dana Ruiz', text: 'Invited Ridgeline Distribution (Paula Grant)' },
    { at: now - 1 * DAY - 2 * HOUR, who: 'Paula Grant', text: 'Opened the setup and added Marcus Lee (IT) to the team' },
    { at: now - 1 * DAY - 90 * MIN, who: 'Paula Grant', text: 'Chose "A file from our system" (SFTP)' },
    { at: now - 1 * DAY, who: 'Paula Grant', text: 'Sent "Connect your file" to Marcus Lee' },
  ],
  lastActivityAt: now - 1 * DAY, nudges: [],
  invitedAt: now - 3 * DAY,
};

// ---------- Summit ----------
const priya = p('Priya Shah', 'priya@summit-example.com', 'EDI Coordinator');
const summit: Supplier = {
  id: 'summit', name: 'Summit National Supply', initials: 'SN', color: '#1D4ED8',
  persona: 'large_distributor',
  contacts: { catalog: priya, orders: priya },
  teammates: [p('Ken Okafor', 'ken@summit-example.com', 'EDI team', 'teammate')],
  primary: priya, requirements: WITH_UPC,
  inviteNote: 'We can take your standard 846/850/856/810 set through Flxpoint.',
  stage: 'in_progress',
  steps: buildSteps(priya, 'edi', (id) =>
    ['welcome', 'team', 'method'].includes(id) ? 'done' : id === 'connect' ? 'in_progress' : 'todo',
  ),
  connection: { method: 'edi' },
  mapping: [], issues: [], products: [],
  edi: {},
  timeline: [
    { at: now - 6 * DAY, who: 'Dana Ruiz', text: 'Invited Summit National Supply (Priya Shah)' },
    { at: now - 4 * DAY - 3 * HOUR, who: 'Priya Shah', text: 'Opened the setup' },
    { at: now - 4 * DAY, who: 'Priya Shah', text: 'Chose "We use EDI"' },
  ],
  lastActivityAt: now - 4 * DAY, nudges: [],
  invitedAt: now - 6 * DAY,
};

// ---------- Tidewater (submitted, waiting on Dana) ----------
const ana = p('Ana Whitfield', 'ana@tidewater-example.com', 'Owner');
const tidewaterProducts: Product[] = [
  { sku: 'TW-SHT-Q-WHT', title: 'Percale Sheet Set Queen White', brand: 'Tidewater', cost: 42, msrp: 109, map: 109, quantity: 36, options: { Size: 'Queen', Color: 'White' }, allowBackorders: false, upc: '840123450011' },
  { sku: 'TW-QLT-K-SND', title: 'Stonewashed Quilt King Sand', brand: 'Tidewater', cost: 68, msrp: 179, map: 179, quantity: 12, options: { Size: 'King', Color: 'Sand' }, allowBackorders: false, upc: '840123450028' },
  { sku: 'TW-TWL-BTH-SEA', title: 'Waffle Bath Towel Seaglass', brand: 'Tidewater', cost: 11, msrp: 29, map: 29, quantity: 80, options: { Color: 'Seaglass' }, allowBackorders: false, upc: '840123450035' },
];
const tidewater: Supplier = {
  id: 'tidewater', name: 'Tidewater Linen Co.', initials: 'TL', color: '#0E7490',
  persona: 'small_brand',
  contacts: { catalog: ana, orders: ana, shipping: ana, billing: ana },
  teammates: [],
  primary: ana, requirements: DEFAULT_REQUIREMENTS,
  inviteNote: 'Your linens would be perfect for our spring catalog.',
  stage: 'submitted',
  steps: buildSteps(ana, 'upload', () => 'done'),
  connection: { method: 'upload', orders: 'email', tracking: 'email', ordersEmail: 'orders@tidewater-example.com', inventoryFrequency: 'daily', testOrder: { status: 'passed', at: now - 1 * DAY } },
  mapping: [], issues: [], products: tidewaterProducts,
  shipping: { carriers: ['UPS'], shipDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], handlingDays: 2, separateSkus: [] },
  policies: { minPrice: 'msrp', blockedMarketplaces: [] },
  seedSummary: { products: 22, warnings: ['3 products missing images'] },
  timeline: [
    { at: now - 5 * DAY, who: 'Dana Ruiz', text: 'Invited Tidewater Linen Co. (Ana Whitfield)' },
    { at: now - 1 * DAY - 20 * MIN, who: 'Ana Whitfield', text: 'Uploaded a spreadsheet with 22 products' },
    { at: now - 1 * DAY - 10 * MIN, who: 'Ana Whitfield', text: 'Test order passed (email)' },
    { at: now - 1 * DAY, who: 'Ana Whitfield', text: 'Sent the setup to Coastline for review' },
  ],
  lastActivityAt: now - 1 * DAY, nudges: [],
  minutesInFlow: 11,
  invitedAt: now - 5 * DAY,
};

// ---------- Mossbank (live) ----------
const lena = p('Lena Brooks', 'lena@mossbank-example.com', 'Founder');
const mossbank: Supplier = {
  id: 'mossbank', name: 'Mossbank Pet Supply', initials: 'MP', color: '#7C3AED',
  persona: 'small_brand',
  contacts: { catalog: lena, orders: lena, shipping: lena, billing: lena },
  teammates: [],
  primary: lena, requirements: DEFAULT_REQUIREMENTS,
  inviteNote: 'Our customers keep asking for your dog beds!',
  stage: 'live',
  steps: buildSteps(lena, 'shopify', () => 'done'),
  connection: { method: 'shopify', shopify: { storeUrl: 'mossbank-pet.myshopify.com', installedAt: now - 7 * DAY, locationId: 'main', variantCount: 48 }, orders: 'shopify', tracking: 'shopify', inventoryFrequency: 'hourly', testOrder: { status: 'passed', at: now - 6 * DAY } },
  mapping: [], issues: [], products: [],
  seedSummary: { products: 48, warnings: [] },
  timeline: [
    { at: now - 9 * DAY, who: 'Dana Ruiz', text: 'Invited Mossbank Pet Supply (Lena Brooks)' },
    { at: now - 7 * DAY, who: 'Lena Brooks', text: 'Connected the Shopify store' },
    { at: now - 6 * DAY, who: 'Lena Brooks', text: 'Sent the setup to Coastline for review' },
    { at: Date.UTC(2026, 10, 30, 15, 0), who: 'Dana Ruiz', text: 'Approved. Mossbank Pet Supply is live' },
  ],
  lastActivityAt: now - 6 * DAY, nudges: [],
  minutesInFlow: 14,
  invitedAt: now - 9 * DAY,
  liveAt: Date.UTC(2026, 10, 30, 15, 0),
};

// ---------- Bluefin (invited, never opened) ----------
const sam = p('Sam Ortega', 'sam@bluefin-example.com', 'Sales Manager');
const bluefin: Supplier = {
  id: 'bluefin', name: 'Bluefin Outdoor', initials: 'BO', color: '#0369A1',
  persona: 'mid_distributor',
  contacts: {},
  teammates: [],
  primary: sam, requirements: DEFAULT_REQUIREMENTS,
  inviteNote: 'Sam, as discussed at the trade show: here is the setup link.',
  stage: 'invited',
  steps: buildSteps(sam, 'api', () => 'todo'),
  connection: { method: 'api' },
  mapping: [], issues: [], products: [],
  timeline: [
    { at: now - 6 * DAY, who: 'Dana Ruiz', text: 'Invited Bluefin Outdoor (Sam Ortega)' },
    { at: now - 6 * DAY + 5 * MIN, who: 'System', text: 'Invite email delivered' },
  ],
  lastActivityAt: now - 6 * DAY, nudges: [],
  invitedAt: now - 6 * DAY,
};

// ---------- Fernhollow (changes requested) ----------
const owen = p('Owen Park', 'owen@fernhollow-example.com', 'Catalog Manager');
const fernhollow: Supplier = {
  id: 'fernhollow', name: 'Fernhollow Kitchenware', initials: 'FK', color: '#BE185D',
  persona: 'mid_distributor',
  contacts: { catalog: owen, orders: owen },
  teammates: [],
  primary: owen, requirements: DEFAULT_REQUIREMENTS,
  inviteNote: 'Excited to bring your cookware to Coastline.',
  stage: 'changes_requested',
  steps: buildSteps(owen, 'ftp_theirs', (id) => (id === 'mapping' ? 'needs_changes' : 'done')),
  connection: { method: 'ftp_theirs', inventoryFrequency: 'daily', orders: 'file', tracking: 'file', testOrder: { status: 'passed', at: now - 3 * DAY } },
  mapping: [], issues: [], products: [],
  seedSummary: { products: 42, warnings: [] },
  changeRequest: {
    stepId: 'mapping',
    message: 'The Cost column looks like retail prices (same as MSRP on 40 of 42 rows). Please map your wholesale column.',
    at: now - 2 * DAY,
  },
  timeline: [
    { at: now - 8 * DAY, who: 'Dana Ruiz', text: 'Invited Fernhollow Kitchenware (Owen Park)' },
    { at: now - 3 * DAY, who: 'Owen Park', text: 'Connected the SFTP folder and matched 12 columns' },
    { at: now - 3 * DAY + 30 * MIN, who: 'Owen Park', text: 'Sent the setup to Coastline for review' },
    { at: now - 2 * DAY, who: 'Dana Ruiz', text: 'Requested changes on "Match your columns"' },
  ],
  lastActivityAt: now - 2 * DAY, nudges: [],
  minutesInFlow: 17,
  invitedAt: now - 8 * DAY,
};

export function makeSeed(): AppState {
  const seed: AppState = structuredClone({
    now: SEED_NOW,
    retailer: { name: 'Coastline Living' as const, user: { name: DANA.name, email: DANA.email, title: DANA.title }, autoNudge: { enabled: true, afterDays: 2 } },
    suppliers: [saltmarsh, ridgeline, summit, tidewater, mossbank, bluefin, fernhollow],
  });
  // every supplier gets its own private link
  seed.suppliers.forEach((s) => { s.inviteToken = crypto.randomUUID(); });
  return seed;
}

/** Who is looking at the supplier setup in the demo (the demo bar's view select). */
export const DEMO_VIEWER: Record<string, string> = {
  saltmarsh: 'jenna@saltmarsh-example.com',
  ridgeline: 'marcus@ridgeline-example.com',
  summit: 'priya@summit-example.com',
};

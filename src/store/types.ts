import type { ShopifyFlow } from '../lib/shopify/flow';

export type SupplierId = string;
export type Method = 'shopify' | 'ftp_theirs' | 'ftp_hosted' | 'upload' | 'api' | 'edi' | 'mixed';
export type MixedJob = 'inventory' | 'orders' | 'tracking';
export type Channel = 'shopify' | 'email' | 'file' | 'api' | 'edi' | 'webhook';
export type PartyKind = 'supplier' | 'teammate' | 'retailer';
export interface Person { name: string; email: string; title?: string }
export interface Party extends Person { kind: PartyKind }

export type FlxField =
  | 'parentSku' | 'sku' | 'title' | 'brand' | 'description' | 'category'
  | 'cost' | 'msrp' | 'map' | 'quantity' | 'upc' | 'mpn' | 'weight' | 'image'
  | 'optionColor' | 'optionSize' | 'status' | 'lastUpdated';

export interface Requirements {
  requiredFields: FlxField[];
  /** extra product info the reseller typed in the invite (e.g. "Country of origin"); the supplier must answer each one */
  customFields?: string[];
  /** no longer asked in the invite (the supplier states their own and the reseller judges at approval); kept for older data */
  minUpdateFrequency?: 'hourly' | 'every4h' | 'daily';
  maxHandlingDays?: number;
  trackingRequired: boolean;
  mapPolicyRequired: boolean;
  madeToOrder: { allowed: boolean; maxLeadDays: number };
  businessDocs: boolean;
  /** which business documents to ask for when businessDocs is on; missing = all three (older invites) */
  businessItems?: BusinessItem[];
}

export type BusinessItem = 'terms' | 'w9' | 'returns';

export type GroupId = 'connect' | 'products' | 'orders' | 'shipping' | 'review';
export type StepId =
  | 'welcome' | 'method'
  | 'connect' | 'skuCheck'
  | 'price' | 'mapping' | 'questions'
  | 'orders'
  | 'shipping'
  | 'review';
export type StepStatus = 'locked' | 'todo' | 'in_progress' | 'done' | 'needs_changes';
export interface StepState {
  id: StepId; group: GroupId; status: StepStatus;
  owner: Party;
  /** sent to a teammate; steps sent together share one `shareId`, the key of the teammate's link
   *  /invite/<token>/t/<shareId>, which shows only those steps */
  handOff?: { to: Party; at: number; expiresAt: number; note?: string; shareId?: string; by?: string };
  activeMs: number;
}

export interface FtpConfig {
  hostedByFlx: boolean; host: string; port: number; username: string; password?: string;
  auth: 'password' | 'ssh'; folder: string; pattern: string; publicKey?: string;
  lastTest?: { ok: boolean; code?: 'host' | 'auth' | 'folder' | 'nofile'; at: number; detail?: string };
}
export interface Connection {
  method: Method;
  shopify?: { storeUrl: string; installedAt?: number; locationId?: string; variantCount?: number; missingSku?: string[] };
  ftp?: FtpConfig;
  inventoryFrequency?: 'hourly' | 'every4h' | 'daily';
  orders?: Channel; tracking?: Channel; ordersEmail?: string; ordersWebhook?: string;
  /** sent = a real test order went out and we're waiting for tracking to come back */
  testOrder?: {
    status: 'idle' | 'running' | 'sent' | 'passed'; at?: number;
    channel?: Channel; po?: string; to?: string; tracking?: { carrier: string; number: string };
    webhook?: { status: number; ms: number };
    /** the test order as it was emailed, so the tracking page can show it */
    order?: TestOrderDetails;
  };
  mixed?: { inventory: Channel; orders: Channel; tracking: Channel; owners?: Partial<Record<MixedJob, Party>>; sentAt?: number };
}

export interface TestOrderDetails {
  date: string; shipMethod?: string;
  lines: { sku: string; title: string; qty: number }[];
  shipTo: { name: string; address1: string; city: string; state: string; zip: string };
}

export interface FieldMapping { column: string; target: FlxField | 'ignore'; confidence: number; confirmed: boolean; sample: string[] }

export type Severity = 'blocking' | 'warning' | 'auto';
export interface IssueFix { id: string; label: string; needsInput?: 'number' | 'money' }
export interface Issue {
  id: string; code: string; severity: Severity;
  title: string; detail: string; skus: string[];
  fixes: IssueFix[]; chosenFixId?: string; input?: string;
  exportTip?: string; ai?: boolean;
}

export interface Product {
  sku: string; parentSku?: string; title: string; brand?: string;
  cost?: number; msrp?: number; map?: number; quantity: number;
  upc?: string; weight?: number; weightUnit?: 'lb'; image?: string;
  options: Record<string, string>;
  allowBackorders: boolean; leadDays?: number; restockDate?: string;
  bundleOf?: { sku: string; qty: number }[]; shipsSeparately?: boolean;
  excluded?: { reason: string }; lifecycle?: 'active' | 'discontinued' | 'backorder';
  sourceRow?: number;
}

export interface Shipping { carriers: string[]; shipDays: string[]; handlingDays: number; separateSkus: string[] }
export interface Policies { minPrice: 'none' | 'msrp' | 'custom'; blockedMarketplaces: string[]; rawNote?: string; otherRule?: string }
export interface Business { paymentTerms?: 'net30' | 'net15' | 'prepaid'; w9Uploaded?: boolean; w9FileName?: string; returnsPolicy?: string }

export interface TimelineEvent { at: number; who: string; text: string }
export interface Nudge {
  at: number; auto: boolean;
  /** who has the ball (the default recipient) */
  to: Party;
  /** who it was actually emailed to, when the reseller changed or added people; missing = just `to` */
  recipients?: Person[];
  stepId: StepId; message: string; subject?: string; cta?: string;
}

export interface EdiFinding {
  code: string; level: 'reject' | 'item' | 'warning' | 'pass';
  segment: string; message: string; fix?: string;
}
export interface Edi846Result {
  status: 'rejected' | 'accepted_with_warnings' | 'accepted';
  importedItems: number; totalItems: number; findings: EdiFinding[];
}

export type EdiReplyCode = '997' | '855' | '856' | '810';
export interface EdiTestDoc { code: EdiReplyCode; text: string }
export interface EdiDocCheck { code: EdiReplyCode; name: string; ok: boolean; checks: { ok: boolean; message: string; fix?: string }[] }
export interface EdiTesting {
  isaId: string; po: string; order850: string; sentAt: number;
  /** how many times the partner answered (round 1 has a planted mistake) */
  round: number;
  replies?: EdiTestDoc[]; results?: EdiDocCheck[]; repliedAt?: number;
  passedAt?: number;
}

export type Stage = 'invited' | 'in_progress' | 'submitted' | 'changes_requested' | 'live' | 'declined';
export type Persona = 'small_brand' | 'mid_distributor' | 'large_distributor';
export type ContactRole = 'catalog' | 'orders' | 'shipping' | 'billing';

export interface Supplier {
  id: SupplierId; name: string; initials: string; color: string;
  /** secret in the supplier's link (/invite/<token>); the only key to the supplier side */
  inviteToken?: string;
  /** optional: the invite no longer asks for it, the supplier picks their path in the flow */
  persona?: Persona;
  contacts: Partial<Record<ContactRole, Party>>;
  primary: Party; requirements: Requirements; inviteNote: string;
  stage: Stage; steps: StepState[]; connection?: Connection;
  mapping: FieldMapping[]; issues: Issue[]; products: Product[];
  priceList?: { matched: number; total: number; inherited: number; edited?: number };
  shipping?: Shipping; policies?: Policies; business?: Business;
  edi?: {
    lastResult?: Edi846Result; restockDates?: Record<string, string>;
    /** the partner's interchange ID, "ZZ:SUMMITNATL", read from their 846 */
    isaId?: string;
    /** reseller-side EDI testing before go-live */
    testing?: EdiTesting;
  };
  timeline: TimelineEvent[]; lastActivityAt: number; nudges: Nudge[];
  /** `stepIds`: every step Coastline reopened (Dec 7: one or more); `stepId` is the first, kept for older data */
  changeRequest?: { stepId: StepId; stepIds?: StepId[]; message: string; at: number; inShopify?: boolean };
  /** a Shopify supplier asked to fix something in their store: nothing reopens, it syncs (cleared on send / approve) */
  shopifyFix?: { message: string; at: number };
  /** the change request the supplier answered by sending the setup again (kept until Coastline acts again) */
  answeredChange?: { stepIds: StepId[]; message: string; at: number; answeredAt: number };
  /** the reseller decided not to work with this supplier: their link closes; `prevStage` lets them reopen it */
  declined?: { at: number; message: string; prevStage: Stage };
  minutesInFlow?: number;
  invitedAt: number;
  liveAt?: number;
  /** demo-only: summary numbers for seeded suppliers whose data we don't simulate */
  seedSummary?: { products: number; warnings: string[] };
  /** people the supplier side already knows (e.g. Theo, Marcus), offered in hand-off */
  teammates: Party[];
  /** Shopify path working state (price source, answers to catalog questions) */
  shopifyFlow?: Partial<ShopifyFlow>;
  /** File path: the sample feed (raw text kept so parsing is always real) */
  fileSource?: { name: string; text: string; from: 'server' | 'hosted' | 'upload' };
  /** File path: values the supplier typed straight into the Fix issues table, by SKU (upper case) */
  cellEdits?: CellEdits;
  /** answers to the reseller's custom fields: a column of their file, or one value for every product */
  extraInfo?: Record<string, ExtraAnswer>;
}

export interface ExtraAnswer { column?: string; value?: string }

export type EditableCol = 'quantity' | 'cost' | 'msrp';
export type CellEdits = Record<string, Partial<Record<EditableCol, string>>>;

export interface AppState {
  now: number;
  retailer: { name: 'Coastline Living'; user: Person; autoNudge: { enabled: boolean; afterDays: number } };
  suppliers: Supplier[];
}

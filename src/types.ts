import type { RevisionPreview } from "./RevisionReview";
export type Role = "ADMIN" | "SALES" | "ACCOUNTING" | "SHIPPING" | "AUDITOR";
export type User = { marketAccess?:import("./marketAccess").MarketAccess; responsibilityScope?: "ALL"|"FOREIGN"|"SPARE_PART"; id: number; name: string; role: Role; email: string; permissions?:string[]; mustChangePassword?: number | boolean };
export type Customer = {
  active?: number;
  isTest?: number;
  isForeign?: number;
  isAgro?: number;
  customerKind?: "PERSON" | "COMPANY";
  country?: string | null;
  id: number;
  code: string;
  name: string;
  city: string;
  phone: string;
  email: string;
  paymentTermDays: number;
  riskLimit: number;
  balance: number;
  codeSource: "AUTO" | "MANUAL" | "EXTERNAL";
  externalSystem?: string;
  externalId?: string;
  tags?: string;
  note?: string | null;
  district?: string | null;
  address?: string | null;
  taxNumber?: string | null;
  taxOffice?: string | null;
  /** Bu cariye açılış bakiyesi (devir) girilmiş mi (1/0). */
  hasOpeningBalance?: number;
};
/** Cari türü etiketleri. DB anahtarı (CUSTOMER) korunur; görünen ad fabrikadaki terimdir. */
export const customerTagLabels: Record<string, string> = {
  CUSTOMER: "Perakende",
  DEALER: "Bayi",
  SUPPLIER: "Tedarikçi",
};
/** Bize mal alan cari mi (perakende veya bayi)? */
export const isBuyer = (tags?: string | null) =>
  (tags || "CUSTOMER").split(",").some((tag) => tag === "CUSTOMER" || tag === "DEALER");
export type Product = {
  technicalHsCode?:string|null;technicalNetKg?:number|null;technicalGrossKg?:number|null;
  exportConfigOnly?:number;
  catalogModels?: string | null;
  catalogReferences?: string | null;
  catalogSource?: string | null;
  partCategory: string;
  inventorySource?: string;
  externalId?: string;
  id: number;
  code: string;
  name: string;
  unit: string;
  unitPrice: number;
  minimumPrice: number;
  vatRate: number;
  stockQuantity: number;
  productGroup?: string;
  productSubgroup?: string;
  manufacturerModel?: string;
  manualPrice?: number;
  stockTracking?: number;
  /** Siparişte yazılan, katalogda görünmeyen ürün (1). */
  isCustom?: number;
};
export type Sale = {
  company?:import("./companies").Company;
  foreignPaymentTerms?:string|null;
  approvalRequired?:number;
  canManage?:boolean;
  fulfillmentStatus?: "DELIVERED"|"PARTIAL"|"PLANNED"|"NOT_SHIPPED";
  isForeign?: number;
  country?: string | null;
  customerId?: number;
  orderKind: string;
  id: number;
  number: string;
  status: string;
  paymentMethod: string;
  grandTotal: number;
  currency: string;
  exchangeRate: number;
  instrumentType?: string;
  instrumentCount: number;
  createdAt: string;
  /** Siparişin iş tarihi (geçmiş tarihli girilebilir); createdAt sisteme giriş zamanıdır. */
  orderDate?: string;
  customerName: string;
  customerCode: string;
  createdBy: string;
};
export type Approval = {
  canDecide:boolean;assignedTo?:string;decidedBy?:string;decidedByEmail?:string;decidedAt?:string;
  shortfallAmount?: number;
  shortfallPolicy?: string | null;
  overpaymentAmount?: number;
  revisionRequestId?: number | null;
  revision?: RevisionPreview | null;
  id: number;
  status: string;
  reason?: string;
  requestedAt: string;
  saleId: number;
  saleNumber: string;
  grandTotal: number;
  currency: string;
  exchangeRate: number;
  paymentMethod: string;
  customerName: string;
  balance: number;
  riskLimit: number;
  requestedBy: string;
};
export type Instrument = {
  canManage?:boolean;
  id: number;
  number: string;
  instrumentType: "CHECK" | "PROMISSORY_NOTE";
  serialNumber?: string;
  bankName?: string;
  issuer?: string;
  issueDate?: string;
  dueDate: string;
  daysToDue: number;
  amount: number;
  currency: string;
  exchangeRate: number;
  tryAmount: number;
  status: string;
  currentHolder?: string;
  customerId?: number;
  customerCode?: string;
  customerName: string;
  saleId?: number | null;
  saleNumber: string;
  collectionDate?: string;
  collectionRate?: number;
  collectedTryAmount?: number;
  exchangeDifference?: number;
  discountCompany?: string;
  discountRate?: number;
  discountFee?: number;
  discountCommission?: number;
  discountTax?: number;
  discountNetAmount?: number;
  discountCashAmount?: number;
  discountFinanceCost?: number;
  discountDate?: string;
  discountPricingMethod?: "DIRECT"|"ANNUAL";
  discountAnnualRate?: number;
  discountDays?: number;
  discountWithRecourse?: number;
  endorsementCompany?: string;
  endorsementAmount?: number;
  endorsementDate?: string;
  endorsementReference?: string;
  /** Siparişe bağlı olmadan cari kartından girilen eski dönem evrakı (1/0). */
  legacy?: number;
};
export type EDocument = {
  id: number;
  documentType: string;
  sourceType: string;
  sourceId: number;
  provider: string;
  externalId?: string;
  uuid?: string;
  documentNumber?: string;
  status: string;
  errorMessage?: string;
  createdAt: string;
  sourceNumber?: string;
};

export const roleLabels: Record<Role, string> = {
  ADMIN: "Yönetici",
  SALES: "Satış",
  ACCOUNTING: "Muhasebe",
  SHIPPING: "Sevkiyat",
  AUDITOR: "Denetçi",
};
export const statusLabels: Record<string, string> = {
  DRAFT: "Taslak",
  PENDING_APPROVAL: "Onay bekliyor",
  REVISION_REQUESTED: "Düzeltme istendi",
  REJECTED: "Reddedildi",
  APPROVED: "Onaylandı",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal",
  PENDING: "Onay bekliyor",
  PLANNED: "Planlandı",
  PAID: "Ödendi",
  INSTRUMENT_CREATED: "Evrak oluştu",
  IN_PORTFOLIO: "Portföyde",
  GIVEN_TO_BANK: "Bankaya verildi",
  COLLECTED: "Tahsil edildi",
  BOUNCED: "Karşılıksız",
  PROTESTED: "Protestolu",
  RETURNED: "İade",
  ENDORSED: "Ciro edildi",
  ASSIGNED: "Temlik edildi",
  DISCOUNTED: "Kırdırıldı",
  QUEUED: "Kuyrukta",
  SENT: "Gönderildi",
  ERROR: "Hata",
  PREPARING: "Hazırlanıyor",
  READY: "Sevke hazır",
  IN_TRANSIT: "Yola çıktı",
  PARTIALLY_DELIVERED: "Kısmi teslim",
  DELIVERED: "Teslim edildi",
};
export const paymentMethodLabels: Record<string, string> = {
  SPLIT: "Birden fazla ödeme yöntemi",
  CASH: "Peşin",
  TERM: "Açık hesap vadeli (havale / EFT)",
  CHECK: "Çek / senet",
  MIXED: "Peşinat + evrak",
  CREDIT_CARD: "Kredi kartı",
  BANK_TRANSFER: "Havale / EFT",
  OPEN_ACCOUNT: "Evraksız alacak",
  PROMISSORY_NOTE: "Senet",
};
export const VAT_RATES = [0, 10, 20] as const;
export const currencySymbol = (currency: string) =>
  ({ TRY: "₺", USD: "$", EUR: "€" } as Record<string, string>)[currency] || currency;
export const money = (value: number, currency = "TRY") =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);

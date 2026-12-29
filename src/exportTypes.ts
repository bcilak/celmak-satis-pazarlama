export const PROFORMA_TEMPLATE = "provided-proforma-v2";
import type { Company } from "./companies";
import type { ForeignTerms } from "./foreignPayments";
export type Technical = {
  englishName: string;
  netKg: number | null;
  grossKg: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  packageLengthCm: number | null;
  packageWidthCm: number | null;
  packageHeightCm: number | null;
  hsCode: string;
  notes: string;
};
export const emptyTechnical = (): Technical => ({
  englishName: "",
  netKg: null,
  grossKg: null,
  lengthCm: null,
  widthCm: null,
  heightCm: null,
  packageLengthCm: null,
  packageWidthCm: null,
  packageHeightCm: null,
  hsCode: "",
  notes: "",
});
export type ProductPhoto = {
  id: number;
  caption: string;
  url: string;
  primary: number;
};
export const documentLabels = {
  PROFORMA: "Proforma",
  INVOICE: "Ticari fatura",
  PACKING: "Paketleme listesi",
} as const;
export type ExportDocumentType = keyof typeof documentLabels;
export type BankAccount = {
  id: string;
  currency: "TRY" | "EUR" | "USD";
  bank: string;
  branch: string;
  beneficiary: string;
  iban: string;
  swift: string;
  confirmed: boolean;
};
export type ExportProfile = {
  legalName: string;
  address: string;
  tax: string;
  registry: string;
  mersis: string;
  email: string;
  phone: string;
  loadingAddress: string;
  confirmed: boolean;
  banks: BankAccount[];
};
export type ExportTemplate = {
  title: string;
  bilingual: boolean;
  showHS: boolean;
  showBank: boolean;
  showSerials: boolean;
  showImages: boolean;
  footer: string;
};
export type ExportLine = {
  key: string;
  saleItemId: number | null;
  shipmentItemId: number | null;
  productId: number;
  code: string;
  name: string;
  description: string;
  unit: string;
  kind: string;
  quantity: number | null;
  available: number;
  unitPrice: number | null;
  netKg: number | null;
  grossKg: number | null;
  hsCode: string;
  serials: string[];
  photos: ProductPhoto[];
};
export type PackageGroup = {
  key: string;
  label: string;
  kind: string;
  count: number | null;
  netKg: number | null;
  grossKg: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  contents: { lineKey: string; quantity: number }[];
};
export type ExportPayload = {
  type: ExportDocumentType;
  documentNumber: string;
  date: string;
  invoiceReference: string;
  issuer: ExportProfile;
  buyer: {
    name: string;
    address: string;
    country: string;
    tax: string;
    contact: string;
    email: string;
    phone: string;
  };
  consignee: string;
  deliveryType: string;
  deliveryPlace: string;
  loadingPlace: string;
  destination: string;
  deliveryDate: string;
  truckPlate: string;
  containerNumber: string;
  sealNumber: string;
  paymentTerms: ForeignTerms;
  bankId: string;
  freight: number;
  insurance: number;
  discount: number;
  overrideReason: string;
  notes: string;
  packingConfirmed: boolean;
  shipmentIds: number[];
  items: ExportLine[];
  packages: PackageGroup[];
  template: ExportTemplate;
};
export const defaultTemplate = (type: ExportDocumentType): ExportTemplate => ({
  title:
    type === "PROFORMA"
      ? "PROFORMA INVOICE"
      : type === "INVOICE"
        ? "COMMERCIAL INVOICE"
        : "PACKING LIST",
  bilingual: true,
  showHS: type !== "PROFORMA",
  showBank: type !== "PACKING",
  showSerials: type === "PACKING",
  showImages: false,
  footer: "",
});
export const emptyProfile = (): ExportProfile => ({
  legalName: "",
  address: "",
  tax: "",
  registry: "",
  mersis: "",
  email: "",
  phone: "",
  loadingAddress: "",
  confirmed: false,
  banks: [],
});
export type ExportFile = {
  invoiceSourceItems?:{saleItemId:number;quantity:number}[];activeShipmentIds?:number[];progressDocuments?:ExportDocumentSummary[];quoteStatus?:string|null;deliveredCount?:number;
  saleCount?:number;shipmentCount?:number;documentCount?:number;draftCount?:number;issuedCount?:number;invoiceCount?:number;packingCount?:number;saleNumbers?:string|null;quoteNumber?:string|null;
  id: number;
  number: string;
  company: Company;
  customerId: number;
  customerName: string;
  currency: string;
  title: string;
  ownerId: number;
  createdAt: string;
  canEdit: boolean;
  quoteId: number | null;
  quoteRevision: number | null;
};
export type ExportFileDetail = {
  file: ExportFile;
  profile: { version: number; data: ExportProfile };
  templates: Record<ExportDocumentType, ExportTemplate>;
  buyer: {
    name: string;
    address: string;
    country: string;
    tax: string;
    contact: string;
    email: string;
    phone: string;
  };
  sales: { id: number; number: string; orderKind: string }[];
  saleItems: ExportLine[];
  quoteItems: ExportLine[];
  shipments: {
    id: number;
    number: string;
    status: string;
    items: ExportLine[];
  }[];
  documents: ExportDocumentSummary[];
  paymentTerms: ForeignTerms;
};
export type ExportDocumentSummary = {
  issuedItems?:{saleItemId:number;quantity:number}[];issuedShipmentIds?:number[];
  id: number;
  fileId: number;
  type: ExportDocumentType;
  number: string;
  currentRevision: number;
  issuedRevision: number | null;
  status: string;
  updatedAt: string;
};
export type ExportDocumentDetail = {
  document: ExportDocumentSummary;
  file: ExportFile;
  revision: number;
  payload: ExportPayload;
  html: string;
  previewHtml?: string;
  previewUpdated?: boolean;
  canEdit: boolean;
  revisions: { revision: number; createdAt: string; createdBy: string }[];
  events: {
    id: number;
    revision: number;
    action: string;
    actor: string;
    note: string;
    createdAt: string;
  }[];
};

export const exportTemplateVersion=(type:ExportDocumentType)=>type==='PROFORMA'?PROFORMA_TEMPLATE:type==='INVOICE'?'provided-invoice-v2':'provided-packing-v3';

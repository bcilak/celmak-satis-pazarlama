import {TrailerConfigurator,TrailerDetails,TrailerOptions} from './TrailerConfigurator';
import {trailerInput,trailerProfiles} from './trailerConfigurations';
import {companies,type Company} from './companies';
import {ForeignPaymentEditor} from './ForeignPaymentEditor';
import {defaultForeignTerms} from './foreignPayments';
import {foreignTermsEnglish,type ForeignTerms} from './foreignPayments';
import {downloadCsv} from './csv';
import {marketLabels,leadSourceLabels} from './businessFilters';
import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import { RecordLink } from "./RecordLink";
import { reportOrdersLink } from "./recordLinks";
import { returnTotal } from "./returnMath";
import { useRemoteResource } from "./useRemoteResource";
import { ListLoadStatus } from "./ListLoadStatus";
import { addBusinessDays, businessToday as todayIso } from "./businessDate";
import { ShipmentForm, type ShipmentDoc } from "./ShipmentForm";
import { PaymentMethods } from "./PaymentMethods";
import { addPaymentMethod, removePaymentMethod, distributedPaymentTypes } from "./paymentSelection";
import { useUnsavedChanges } from "./useUnsavedChanges";
import { UnsavedChangesDialog } from "./UnsavedChangesDialog";
import { RevisionRequests, type RevisionRequest } from "./RevisionReview";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChartColumn, PencilLine, Pencil, Plus, Printer, StickyNote, TriangleAlert, Undo2, X } from "lucide-react";
import { api } from "./api";
import celmakLogo from "./assets/celmak-logo.jpg";
import { ReportTabs } from "./UnbackedReport";
import { VAT_RATES, currencySymbol, money, paymentMethodLabels, statusLabels, type Product } from "./types";

/* ------------------------------------------------------------------ */
/* Ortak yardımcılar                                                   */
/* ------------------------------------------------------------------ */

const longDate = (value?: string | null) => {
  if (!value) return "—";
  const date = value.length > 10 ? new Date(value.replace(" ", "T") + "Z") : new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" }).format(date);
};
const shortDate = (value?: string | null) => {
  if (!value) return "";
  const date = value.length > 10 ? new Date(value.replace(" ", "T") + "Z") : new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
};
// Bugün Türkiye saatine göre (UTC gece yarısından önce bir gün geride kalmasın).

const qty = (value: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(value);

/* ------------------------------------------------------------------ */
/* Para girişi: binlik nokta, ondalık virgül ve para birimi işareti    */
/* ------------------------------------------------------------------ */

const groupThousands = (digits: string) => digits.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** 1250000.5 → "1.250.000,5" (en fazla 2 ondalık). Varsayılan sıfır görünümü boştur; bakiye sıfırlamada showZero ile gerçek 0 gösterilir. */
function formatAmountText(value: number, showZero = false) {
  if (!value) return value === 0 && showZero ? "0" : "";
  const [whole, fraction] = Math.abs(value).toFixed(2).split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return groupThousands(whole) + (trimmed ? `,${trimmed}` : "");
}

export function MoneyInput({
  value,
  onChange,
  currency = "TRY",
  required,
  placeholder = "0,00",
  invalid,
  readOnly,
  showZero = false,
}: {
  value: number;
  onChange: (value: number) => void;
  currency?: string;
  required?: boolean;
  placeholder?: string;
  invalid?: boolean;
  readOnly?: boolean;
  /** Keep zero as a real input value in fields that explicitly allow resetting a balance. */
  showZero?: boolean;
}) {
  // Yazarken kullanıcının metni korunur; odak yokken metin her zaman değerden türetilir
  // (ör. "tutarları eşit dağıt" sonrası güncel tutar görünür).
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : formatAmountText(value, showZero);
  const handle = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const raw = input.value;
    const caret = input.selectionStart ?? raw.length;
    const significantBeforeCaret = raw.slice(0, caret).replace(/[^\d,]/g, "").length;
    let cleaned = raw.replace(/[^\d,]/g, "");
    const comma = cleaned.indexOf(",");
    if (comma >= 0) cleaned = cleaned.slice(0, comma + 1) + cleaned.slice(comma + 1).replace(/,/g, "").slice(0, 2);
    const whole = comma >= 0 ? cleaned.slice(0, comma) : cleaned;
    const fraction = comma >= 0 ? cleaned.slice(comma + 1) : undefined;
    const next = (whole ? groupThousands(whole) : fraction !== undefined ? "0" : "") + (fraction !== undefined ? `,${fraction}` : "");
    setText(next);
    onChange(next ? Number(`${whole || "0"}.${fraction || "0"}`) : 0);
    // İmleci, noktalar eklendikten sonra da aynı rakamın yanında tut.
    requestAnimationFrame(() => {
      let seen = 0;
      let position = 0;
      while (position < next.length && seen < significantBeforeCaret) {
        if (/[\d,]/.test(next[position])) seen++;
        position++;
      }
      input.setSelectionRange(position, position);
    });
  };
  return (
    <span className={invalid ? "money-input invalid" : "money-input"}>
      <input
        inputMode="decimal"
        autoComplete="off"
        required={required}
        readOnly={readOnly}
        placeholder={placeholder}
        value={shown}
        onChange={handle}
        onFocus={() => {
          setText(formatAmountText(value, showZero));
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
      />
      <b aria-hidden="true">{currencySymbol(currency)}</b>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Evraksız alacak uyarısı                                             */
/* ------------------------------------------------------------------ */
// Teslim alınan çek/senet ve tahsilatlar cariye alacak olarak işlendiği için
// pozitif cari bakiye = henüz evrak veya ödeme ile karşılanmamış (evraksız) alacaktır.

export function UnbackedReceivableBadge({ balance }: { balance: number }) {
  if (balance <= 0.009) return null;
  return (
    <span className="unbacked-badge" role="img" aria-label="Evraksız alacak var" title={`Evraksız alacak: ${money(balance)} — çek/senet ya da ödeme ile karşılanmamış cari borç`}>
      !
    </span>
  );
}

export function UnbackedReceivableNotice({ balance }: { balance: number }) {
  if (balance <= 0.009) return null;
  return (
    <div className="unbacked-notice" role="status">
      <TriangleAlert />
      <div>
        <b>Evraksız alacak: {money(balance)}</b>
        <span>Bu tutar için henüz çek/senet alınmadı ya da ödeme yapılmadı. Evrak veya tahsilat girildiğinde uyarı kendiliğinden kalkar.</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cari notu                                                           */
/* ------------------------------------------------------------------ */

export function CustomerNoteEditor({ customerId, note, canEdit, onSaved }: { customerId: number; note?: string | null; canEdit: boolean; onSaved: (note: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api(`/customers/${customerId}/note`, { method: "PUT", body: JSON.stringify({ note: draft }) });
      onSaved(draft.trim());
      setEditing(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel customer-note">
      <div className="customer-note-head">
        <StickyNote />
        <b>Cari notu</b>
        {canEdit && !editing && (
          <button type="button" className="mini-btn" onClick={() => { setDraft(note || ""); setEditing(true); }}>
            <Pencil /> {note ? "Düzenle" : "Not ekle"}
          </button>
        )}
      </div>
      {editing ? (
        <>
          <textarea maxLength={1000} rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Örn. Ödemeleri ayın 15'inde yapar, sevkiyatı depodan teslim alır…" />
          {error && <div className="error-box">{error}</div>}
          <div className="head-actions">
            <button type="button" className="mini-btn" onClick={() => setEditing(false)} disabled={busy}>Vazgeç</button>
            <button type="button" className="primary-btn" onClick={save} disabled={busy}>{busy ? "Kaydediliyor…" : "Notu kaydet"}</button>
          </div>
        </>
      ) : (
        <p className={note ? "" : "muted"}>{note || "Bu cari için not girilmemiş."}</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Yazdırma / PDF şablonları                                           */
/* ------------------------------------------------------------------ */

function PrintFrame({ title, fileName, children, shipment = false }: { title: string; fileName: string; children: ReactNode; shipment?: boolean }) {
  const navigate = useNavigate();
  const documentRef = useRef<HTMLElement>(null);
  const printLock = useRef(false);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");
  const print = async () => {
    if (printLock.current) return;
    printLock.current = true; setPrinting(true); setPrintError("");
    try {
      await document.fonts.ready;
      await Promise.all(Array.from(documentRef.current?.querySelectorAll("img") || []).map(async image => {
        if (!image.complete || !image.naturalWidth) await image.decode();
        if (!image.naturalWidth) throw new Error("Logo yüklenemedi.");
      }));
      window.print();
    } catch {
      setPrintError("Belge görselleri hazırlanamadı. Sayfayı yenileyip tekrar deneyin; logo eksik halde yazdırılmadı.");
    } finally { printLock.current = false; setPrinting(false); }
  };
  useEffect(() => {
    const previous = document.title;
    document.title = fileName; // Tarayıcı PDF dosya adını sayfa başlığından alır.
    return () => {
      document.title = previous;
    };
  }, [fileName]);
  return (
    <>
      <div className="print-toolbar no-print">
        <button type="button" className="mini-btn" onClick={() => navigate(-1)}><ArrowLeft /> Geri</button>
        <div>
          <b>{title}</b>
          <span>PDF almak için “Yazdır / PDF” düğmesine basın, açılan pencerede Hedef olarak “PDF olarak kaydet”i seçin.</span>
        </div>
        <button type="button" className="primary-btn" disabled={printing} onClick={print}><Printer /> {printing ? "Belge hazırlanıyor…" : "Yazdır / PDF olarak kaydet"}</button>
      </div>
      <p className="no-print print-error" role="alert">{printError}</p>
      <article ref={documentRef} className={shipment ? "print-doc shipment-document" : "print-doc"}>{children}</article>
    </>
  );
}

type SaleDoc = {
  quoteConversion?:{reason?:string;actor:string;createdAt:string;changes:import("./quoteOrder").QuoteOrderChange[]}|null;
  exportFiles?:{id:number;number:string;title:string;linkedToOrder?:number}[];
  exportDocuments?:(import("./exportTypes").ExportDocumentSummary & {fileTitle:string})[];
  approvalHistory?:import('./ApprovalHistory').ApprovalHistoryEntry[];
  paymentSummary?:{recorded:boolean;balanceTry:number|null;outstandingTry:number|null;creditTry:number|null};
  sale: {
    id: number; number: string; status: string; implicitPaymentAmount?:number; company?:Company;issuerSnapshot?:string|null;sourceQuoteId?:number;sourceQuoteRevision?:number;sourceQuoteNumber?:string;note?: string; foreignPaymentTerms?:string|null; paymentMethod: string; shortfallAmount?: number; shortfallPolicy?: string | null; overpaymentAmount?: number; overpaymentPolicy?: string | null; cardInstallments?: number | null; orderKind?: "MACHINE" | "SPARE_PART";
    subtotal: number; vatTotal: number; grandTotal: number; downPayment: number; advanceAmount: number;
    currency: string; exchangeRate: number; createdAt: string; orderDate?: string; approvedAt?: string | null;
    customerId: number; customerCode: string; customerName: string; customerIsTest?: number; customerTaxNumber?: string; customerTaxOffice?: string; customerPhone?: string; customerEmail?: string; customerCity?: string; customerDistrict?: string; customerAddress?: string;
    approvalRequired?:number;advanceAppliedTry?:number;responsibleUserId?:number;isForeign?:number;formName?: string | null; createdBy: string; approvalAssignee?: string;
  };
  items: { trailerConfigJson?:string|null; id: number; productId: number; code: string; name: string; unit: string; model?: string; productGroup?: string; quantity: number; unitPrice: number; vatRate: number; lineTotal: number; shippedQuantity: number; deliveredQuantity?:number; returnedQuantity: number }[];
  schedule: { id: number; sequenceNo: number; accountAmount?:number; paymentType: string; dueDate: string; foreignLabel?:string;dueBasis?:string;baseDate?:string;termDays?:number;amount: number; paidAmount: number; currency: string; status: string; instrumentId?: number | null; instrumentNumber?: string | null; instrumentStatus?: string | null }[];
  shipments: { id: number; number: string; status: string; plannedDate: string; actualDate?: string; dispatchNumber?: string; deliveryAddress?: string }[];
  returns: { id: number; number: string; returnDate: string; reason: string; subtotal: number; vatTotal: number; grandTotal: number; currency: string; createdBy: string; items: { quantity: number; lineTotal: number; name: string; code: string; unit: string }[] }[];
  revisionRequests?: RevisionRequest[];
  amendments?: { id: number; number: string; amendmentDate: string; reason: string; previousTotal: number; newTotal: number; difference: number; currency: string; settlement: string; settlementDueDate?: string | null; createdBy: string; changes: { oldConfig?:string|null;newConfig?:string|null;product: string; oldQuantity: number; newQuantity: number; oldTotal: number; newTotal: number }[]; paymentPlan?: { accountExcess?:number;orderPaymentTarget?:number; replaced: { paymentType: string; dueDate: string; amount: number; instrumentNumber?: string | null }[]; plan: PlanRow[] } | null }[];
};
export type { SaleDoc };

// Çelmak'ın matbu sipariş formu (Doküman No SP.FR.02) düzeninde basılır.
const ORDER_FORM_ROWS = 14;

export function SalePrint() {
  const {id}=useParams();
  return <SalePrintContent key={id} id={id}/>;
}
function SalePrintContent({id}:{id:string|undefined}) {
  const {data,error,loading,reload}=useRemoteResource<SaleDoc>(`/sales/${id}/detail`);
  const [formName, setFormName] = useState("");
  const [confirmedName, setConfirmedName] = useState("");
  if (!data) return <ListLoadStatus loading={loading} error={error} onRetry={reload}/>;
  const printedName=data.sale.formName?.trim()||confirmedName;
  if (!printedName) return (
    <section className="panel no-print">
      <h1>Sipariş formunda hangi isim yer alsın?</h1>
      <p>Formun altındaki isim alanına yazılacak kişiyi girin. Bu seçim siparişi sistemde oluşturan kullanıcı bilgisini değiştirmez.</p>
      <form onSubmit={event => { event.preventDefault(); if (formName.trim()) setConfirmedName(formName.trim()); }}>
        <label className="field"><span>Ad soyad</span><input autoFocus required maxLength={100} value={formName} onChange={event => setFormName(event.target.value)} placeholder="Formda yer alacak ad soyad" /></label>
        <button className="primary-btn" disabled={!formName.trim()}>Sipariş formunu hazırla</button>
      </form>
    </section>
  );
  const s = data.sale;
  const cur = s.currency;
  const remaining = Math.max(0, s.grandTotal - s.downPayment - s.advanceAmount);
  // Sıra No: SAT-2026-000123 → 2026/000123
  const serial = s.number.replace(/^[A-Z]+-(\d{4})-(\d+)$/, "$1/$2");
  const address = [s.customerAddress, [s.customerDistrict, s.customerCity].filter(Boolean).join(" / ")].filter(Boolean).join(" ");
  const activeShipments = data.shipments.filter((x) => x.status !== "CANCELLED").sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
  const firstShipment = activeShipments[0];
  const shipmentAddress = firstShipment?.deliveryAddress || address;
  const noVat=Boolean(s.isForeign)&&s.vatTotal===0&&data.items.every(item=>item.vatRate===0);
  const vatRates = Array.from(new Set(data.items.map((x) => x.vatRate))).sort((a, b) => a - b);
  const vatLabel = vatRates.length === 1 ? `% ${vatRates[0]} KDV` : `KDV (${vatRates.map((r) => `%${r}`).join(", ")})`;
  const approved = s.status === "APPROVED" || s.status === "COMPLETED";
  const installments = data.schedule.filter((x) => x.sequenceNo > 0).sort((a, b) => a.sequenceNo - b.sequenceNo);
  const issuer=s.issuerSnapshot?JSON.parse(s.issuerSnapshot):companies[s.company||"CELMAK"];
  const method = s.foreignPaymentTerms?foreignTermsEnglish(JSON.parse(s.foreignPaymentTerms) as ForeignTerms):paymentMethodLabels[s.paymentMethod] || s.paymentMethod;
  const blankRows = Math.max(0, ORDER_FORM_ROWS - data.items.length);
  return (
    <PrintFrame title={`${s.number} sipariş formu`} fileName={`${s.number} Siparis Formu`}>
      <div className="no-print" style={{ marginBottom: 16 }}>
        <span>Formdaki isim: <b>{printedName}</b> </span>
        {!data.sale.formName&&<button type="button" className="mini-btn" onClick={() => setConfirmedName("")}>İsmi değiştir</button>}
      </div>
      <div className="order-form">
        {!!s.customerIsTest&&<p className="shipment-status-notice"><b>TEST CARİSİ — GERÇEK İŞLEM DEĞİLDİR</b></p>}
        <header className="of-head">
          {s.company==='CELPA'?<strong style={{fontSize:32}}>ÇELPA</strong>:<img src={celmakLogo} alt="Çelmak Tarım Makinaları" />}
          {s.isForeign||s.company==='CELPA'?<div className="of-company"><span>{issuer.legalName}</span><span>{issuer.address}</span><span>{issuer.tax}</span><span>Sıra No: {serial}</span></div>:<>
          <div className="of-company">
            <span>ÇELMAK TARIM MAKİNALARI TİC. SAN. LTD. ŞTİ.</span>
            <span>Yeni Sanayi Sitesi 48. Sokak No:8 Balıkesir / TÜRKİYE</span>
            <span>T. 0 266 246 28 00-01 F. 0 266 246 28 02</span>
            <span className="of-web">
              <span>www.celmak.com&nbsp;&nbsp;info@celmak.com</span>
              <span>Sıra No : {serial}</span>
            </span>
          </div>
          </>}
          {!approved && <div className="of-stamp">{statusLabels[s.status] || s.status}</div>}
        </header>
        <h1 className="of-title">SİPARİŞ FORMU</h1>
        <table className="of-info">
          <colgroup><col style={{ width: "27%" }} /><col style={{ width: "40%" }} /><col style={{ width: "15%" }} /><col style={{ width: "18%" }} /></colgroup>
          <tbody>
            <tr><th>MÜŞTERİ ÜNVANI</th><td>{s.customerName}</td><th>TARİHİ</th><td>{shortDate(s.orderDate || s.createdAt)}</td></tr>
            <tr><th>ADRESİ</th><td>{address}</td><th>SEVK TARİHİ</th><td>{shortDate(firstShipment?.actualDate || firstShipment?.plannedDate)}</td></tr>
            <tr><th>SEVKİYAT ADRESİ</th><td>{shipmentAddress}</td><th>VERGİ DAİRESİ</th><td>{s.customerTaxOffice}</td></tr>
            <tr><th>TELEFON</th><td>{s.customerPhone}</td><th>TC/VERGİ NO</th><td>{s.customerTaxNumber}</td></tr>
            <tr><th>FAX/ E-POSTA</th><td>{s.customerEmail}</td><th>TEKLİF NO</th><td>{s.sourceQuoteNumber}{s.sourceQuoteRevision?` / R${s.sourceQuoteRevision}`:""}</td></tr>
          </tbody>
        </table>
        <table className="of-items">
          <colgroup><col style={{ width: "44.5%" }} /><col style={{ width: "11%" }} /><col style={{ width: "9%" }} /><col style={{ width: "14.5%" }} /><col style={{ width: "21%" }} /></colgroup>
          <thead>
            <tr><th>ÜRÜN CİNSİ</th><th>MİKTARI</th><th>BİRİMİ</th><th>BİRİM FİYATI</th><th className="of-spaced">TUTARI</th></tr>
          </thead>
          <tbody>
            {data.items.map((item) => (
              <tr key={item.id}>
                <td>{item.name}<TrailerDetails raw={item.trailerConfigJson} expanded/>{item.model && item.model !== item.name ? <small> · {item.model}</small> : null}</td>
                <td className="num">{qty(item.quantity)}</td>
                <td className="center">{(item.unit || "ADET").toLocaleUpperCase("tr-TR")}</td>
                <td className="num">{money(item.lineTotal / item.quantity, cur)}</td>
                <td className="num">{money(item.lineTotal, cur)}</td>
              </tr>
            ))}
            {Array.from({ length: blankRows }, (_, i) => (
              <tr key={`blank-${i}`} className="blank"><td /><td /><td className="center">ADET</td><td /><td /></tr>
            ))}
          </tbody>
        </table>
        <p className="of-bank">ÇELMAK TARIM MAK. SAN. TİC. LTD. ŞTİ. işbank Balıkesir Şubesi İban TR69 0006 4000 0012 1003 4047 42</p>
        <table className="of-bottom">
          <colgroup><col style={{ width: "21%" }} /><col style={{ width: "43.5%" }} /><col style={{ width: "14.5%" }} /><col style={{ width: "21%" }} /></colgroup>
          <tbody>
            <tr className="of-delivery"><td className="center">TESLİM ŞEKLİ: BALIKESİR</td><td className="center"><b>İMZALI KAŞELİ OLARAK ONAYINIZI BEKLİYORUZ.</b></td><td /><td /></tr>
            <tr className="of-tall"><td rowSpan={2} className="center">ÖDEME</td>
              <td rowSpan={2} className="of-payment">
                <b>{method}{s.paymentMethod === "CREDIT_CARD" && s.cardInstallments && s.cardInstallments > 1 ? ` · ${s.cardInstallments} taksit` : ""}</b>
                {s.foreignPaymentTerms&&<span>Current payment terms; previously paid sections and revision history are retained separately.</span>}
                {s.downPayment > 0 && <span>Peşinat: {money(s.downPayment, cur)}</span>}
                {data.paymentSummary?.recorded&&<span>Bakiye yalnızca bu siparişe bağlanan cari hareketlerden hesaplanır. Genel cari ödemeleri ve toplam bakiye cari ekstresinde izlenir.</span>}
                {s.advanceAmount > 0 && <span>Avanstan mahsup: {money(s.advanceAmount, cur)} · TL bakiyeden {money(s.advanceAppliedTry??s.advanceAmount*s.exchangeRate)} · sipariş kuru {qty(s.exchangeRate)}</span>}
                {installments.map((row) => (
                  <span key={row.id}>{row.sequenceNo}. vade tarihi: {row.dueDate?shortDate(row.dueDate):"Date pending"} · {row.foreignLabel||paymentMethodLabels[row.paymentType] || row.paymentType} · {money(row.amount, row.currency)}{(row.accountAmount||0)>0?` (cari borç/alacak payı: ${money(row.accountAmount!,row.currency)})`:""}</span>
                ))}
                {cur !== "TRY" && <span>Döviz: {cur} · Kur {qty(s.exchangeRate)} · TL karşılığı {money(s.grandTotal * s.exchangeRate)}</span>}
                {(s.overpaymentAmount||0)>0&&<span className="of-note">Ödeme planının {money(s.overpaymentAmount!,cur)} tutarındaki kısmı önceki/diğer cari borçlar içindir; ürün toplamına dahil değildir.</span>}
                {s.note && <span className="of-note">Not: {s.note}</span>}
                {data.amendments?.length ? <span className="of-note">Revize edildi: {data.amendments.map((a) => `${a.number} (${shortDate(a.amendmentDate)})`).join(", ")}</span> : null}
              </td>
              <td>TOPLAM</td><td className="num"><b>{money(s.grandTotal, cur)}</b></td></tr>
            <tr className="of-tall"><td>{data.paymentSummary?.recorded?"BAKİYE (TL):":"PLANLANAN BAKİYE:"}</td><td className="num">{data.paymentSummary?.recorded?money(data.paymentSummary.outstandingTry??0):money(remaining, cur)}{(data.paymentSummary?.creditTry||0)>0&&<small>Siparişe bağlı alacak: {money(data.paymentSummary!.creditTry!)}</small>}</td></tr>
            <tr><td rowSpan={noVat?2:3} className="center of-last">{printedName.toLocaleUpperCase("tr-TR")} </td>
              <td rowSpan={noVat?2:3} className="of-approval of-last"><b>MÜŞTERİ ONAYI:</b></td>
              <td>ARA TOPLAM</td><td className="num">{money(s.subtotal, cur)}</td></tr>
            {!noVat&&<tr><td>{vatLabel}</td><td className="center">DAHİL <small>({money(s.vatTotal, cur)})</small></td></tr>}
            <tr><td>GENEL TOPLAM</td><td className="num"><b>{money(s.grandTotal, cur)}</b></td></tr>
          </tbody>
        </table>
        <p className="of-disclaimer">Şirketimizin iş bu formun tamamını veya bir kısmını ve şartları tek taraflı olarak değiştirme veya iptal hakkını saklı tutar.</p>
        <table className="of-docinfo">
          <colgroup><col style={{ width: "21%" }} /><col style={{ width: "29.5%" }} /><col style={{ width: "28.5%" }} /><col style={{ width: "21%" }} /></colgroup>
          <tbody><tr><td>Doküman No : SP.FR.02</td><td>Yayın Tarihi : 04.11.2025</td><td>Revizyon Tarihi :</td><td>Rev : 00</td></tr></tbody>
        </table>
      </div>
    </PrintFrame>
  );
}

export function ShipmentPrint() {
  const { id } = useParams();
  const [data, setData] = useState<ShipmentDoc | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<ShipmentDoc>(`/shipments/${id}`, { signal: controller.signal }).then(result => { if (!controller.signal.aborted) { setError(""); setData(result); } }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [id]);
  if (error) return <div className="error-box">{error}</div>;
  if (!data || Number(data.shipment.id) !== Number(id)) return <div className="loading">Sevk formu hazırlanıyor…</div>;
  const sh = data.shipment;
  return <PrintFrame title={`${sh.number} sevk formu`} fileName={`${sh.number} Sevk Formu`} shipment><ShipmentForm data={data}/></PrintFrame>;
}

/* ------------------------------------------------------------------ */
/* Makine sipariş raporu                                               */
/* ------------------------------------------------------------------ */

type ReportRow = {
  customerId: number; customerCode: string; customerName: string; customerCity?: string; isDealer: number; productCode:string;
  productId: number; productName: string; model?: string; productGroup?: string; productSubgroup?: string;
  quantity: number; returnedQuantity: number; shippedQuantity: number; tryTotal: number; orderCount: number;
};
type Report = { from: string; to: string; includePending: boolean; rows: ReportRow[] };

export function MachineReport() {
  const [params,setParams]=useSearchParams();
  const from=params.get('from')||`${todayIso().slice(0,4)}-01-01`,to=params.get('to')||todayIso();
  const includePending=params.get('includePending')==='true',dealersOnly=params.get('dealersOnly')!=='false';
  const tab=params.get('reportView')==='dealers'?'dealers':'models';
  const change=(key:string,value:string)=>setParams(current=>{const next=new URLSearchParams(current);next.set(key,value);return next;});
  const setFrom=(value:string)=>change('from',value),setTo=(value:string)=>change('to',value);
  const setIncludePending=(value:boolean)=>change('includePending',String(value)),setDealersOnly=(value:boolean)=>change('dealersOnly',String(value));
  const setTab=(value:'models'|'dealers')=>change('reportView',value);
  const showReport=(view:'models'|'dealers',onlyDealers:boolean)=>setParams(current=>{const next=new URLSearchParams(current);next.set('reportView',view);next.set('dealersOnly',String(onlyDealers));return next;});
  const dateError=!from||!to?"Başlangıç ve bitiş tarihini seçin.":from>to?"Başlangıç tarihi bitiş tarihinden sonra olamaz.":"";
  const {data,error,loading,reload}=useRemoteResource<Report>(dateError?null:`/reports/machine-orders?orderKind=MACHINE&from=${from}&to=${to}&includePending=${includePending}`);
  const rows = useMemo(() => data?.rows || [], [data]);
  const ordersLink=(customerId?:number,productId?:number,productGroup?:string)=>reportOrdersLink({from,to,includePending,customerId,productId,productGroup});
  const net = (row: { quantity: number; returnedQuantity: number }) => row.quantity - row.returnedQuantity;

  const modelGroups = useMemo(() => {
    type ModelTotal = { productId:number; productName: string; model?: string; group: string; quantity: number; returned: number; shipped: number; customers: Set<number>; tryTotal: number };
    const byProduct = new Map<number, ModelTotal>();
    for (const row of rows) {
      const current = byProduct.get(row.productId) || { productId:row.productId, productName: row.productName, model: row.model, group: row.productGroup || "Diğer", quantity: 0, returned: 0, shipped: 0, customers: new Set<number>(), tryTotal: 0 };
      current.quantity += row.quantity;
      current.returned += row.returnedQuantity;
      current.shipped += row.shippedQuantity;
      current.tryTotal += row.tryTotal;
      current.customers.add(row.customerId);
      byProduct.set(row.productId, current);
    }
    const groups = new Map<string, ModelTotal[]>();
    for (const product of byProduct.values()) groups.set(product.group, [...(groups.get(product.group) || []), product]);
    return [...groups.entries()]
      .map(([group, products]) => ({ group, products: products.sort((a, b) => a.productName.localeCompare(b.productName, "tr")) }))
      .sort((a, b) => a.group.localeCompare(b.group, "tr"));
  }, [rows]);

  const dealerBlocks = useMemo(() => {
    const byCustomer = new Map<number, { name: string; code: string; city?: string; isDealer: boolean; lines: ReportRow[] }>();
    for (const row of rows) {
      if (dealersOnly && !row.isDealer) continue;
      const current = byCustomer.get(row.customerId) || { name: row.customerName, code: row.customerCode, city: row.customerCity, isDealer: Boolean(row.isDealer), lines: [] };
      current.lines.push(row);
      byCustomer.set(row.customerId, current);
    }
    return [...byCustomer.values()]
      .map((block) => ({ ...block, total: block.lines.reduce((sum, line) => sum + net(line), 0) }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "tr"));
  }, [rows, dealersOnly]);

  const totalMachines = rows.reduce((sum, row) => sum + net(row), 0);
  const totalShipped = rows.reduce((sum, row) => sum + row.shippedQuantity, 0);
  const dealerCount = new Set(rows.filter((row) => row.isDealer).map((row) => row.customerId)).size;
  const modelCount = new Set(rows.map((row) => row.productId)).size;

  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">RAPORLAR</span>
          <h1>Bayi / model raporu</h1>
          <p>Hangi modelden toplam kaç makine sipariş edildiğini ve hangi bayiye kaç adet gittiğini görün.</p>
        </div>
        <div className="head-actions no-print"><button type="button" className="mini-btn" disabled={!data||!!dateError||loading} onClick={()=>downloadCsv('celmak-bayi-model-raporu.csv',['Cari kodu','Cari','Bayi','Kategori','Model / ürün','Ürün kodu','Sipariş','İade','Net adet','Teslim edilen (brüt)','Teslim bekleyen','Net tutar TL'],rows.filter(r=>tab!=='dealers'||!dealersOnly||r.isDealer).map(r=>[r.customerCode,r.customerName,r.isDealer?'Evet':'Hayır',r.productGroup,r.productName,r.productCode,r.quantity,r.returnedQuantity,net(r),r.shippedQuantity,Math.max(0,r.quantity-r.shippedQuantity),r.tryTotal]))}>Filtredeki raporu CSV indir</button><button type="button" className="primary-btn" disabled={!data||!!dateError||loading} onClick={() => window.print()}><Printer /> Yazdır / PDF</button></div>
      </div>
      <div className="no-print"><ReportTabs /></div>
      <section className="panel report-filters no-print">
        <label className="field"><span>Başlangıç</span><input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>Bitiş</span><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="check-field"><input type="checkbox" checked={includePending} onChange={(e) => setIncludePending(e.target.checked)} /> Onay bekleyen siparişleri de say</label>
        <small>Sipariş tarihine göre süzülür. İadeler net adet ve tutardan düşülür. Teslim edilen adet brüttür; henüz planlanan sevkiyatlar teslim sayılmaz.</small>
      </section>
      <p className="info-note">{marketLabels[params.get('market')||'ALL']} · {leadSourceLabels[params.get('leadSource')||'ALL']} · Ana mamul · Sipariş tarihine göre {from} - {to}. İadeler ayrı gösterilir; teslim bekleyen miktar sipariş adedinden brüt teslim edilen adedin çıkarılmasıyla hesaplanır.</p>
      <p className="print-only report-range">{longDate(from)} – {longDate(to)} · {includePending ? "Onaylı + onay bekleyen" : "Yalnızca onaylı"} siparişler</p>
      {dateError&&<p className="error-box" role="alert">{dateError}</p>}
      <ListLoadStatus loading={loading} error={error} onRetry={reload}/>
      {data&&<>
      <div className="metric-grid report-metrics">
        <button type="button" className="metric drill-card" onClick={()=>{showReport("dealers",false);document.getElementById("rapor-detaylari")?.scrollIntoView({behavior:"smooth"});}}><div><small>Toplam makine</small><strong>{qty(totalMachines)}</strong><p>İadeler düşülmüş net adet</p></div></button>
        <button type="button" className="metric drill-card" onClick={()=>{showReport("dealers",false);document.getElementById("rapor-detaylari")?.scrollIntoView({behavior:"smooth"});}}><div><small>Teslim edilen (brüt)</small><strong>{qty(totalShipped)}</strong><p>Teslim bekleyen: {qty(Math.max(0, rows.reduce((s, r) => s + r.quantity, 0) - totalShipped))}</p></div></button>
        <button type="button" className="metric drill-card" onClick={()=>{showReport("models",false);document.getElementById("rapor-detaylari")?.scrollIntoView({behavior:"smooth"});}}><div><small>Model sayısı</small><strong>{modelCount}</strong><p>Sipariş alan farklı model</p></div></button>
        <button type="button" className="metric drill-card" onClick={()=>{showReport("dealers",true);document.getElementById("rapor-detaylari")?.scrollIntoView({behavior:"smooth"});}}><div><small>Bayi sayısı</small><strong>{dealerCount}</strong><p>Bu dönemde sipariş veren bayi</p></div></button>
      </div>
      <div className="detail-tabs no-print" id="rapor-detaylari">
        <button className={tab === "models" ? "active" : ""} onClick={() => setTab("models")}>Model bazında toplam</button>
        <button className={tab === "dealers" ? "active" : ""} onClick={() => setTab("dealers")}>Bayi bazında dağılım</button>
      </div>
      </>}
      {!data ? (
        <div className="info-note">{loading?"Rapor hazırlanıyor…":"Rapor için geçerli tarihleri seçip yeniden deneyin."}</div>
      ) : !rows.length ? (
        <section className="panel"><div className="empty-inline"><ChartColumn /><span>Seçilen tarih aralığında makine siparişi yok.</span></div></section>
      ) : tab === "models" ? (
        <section className="panel">
          <div className="table-wrap">
            <table className="report-table">
              <thead><tr><th>Model</th><th className="num">Sipariş</th><th className="num">İade</th><th className="num">Net adet</th><th className="num">Teslim edilen (brüt)</th><th className="num">Teslim bekleyen</th><th className="num">Cari sayısı</th></tr></thead>
              <tbody>
                {modelGroups.map(({ group, products }) => (
                  <ReportGroup key={group} group={group} products={products} ordersLink={ordersLink}/>
                ))}
                <tr className="report-grand"><td>Genel toplam</td><td className="num"><NavLink to={ordersLink()}>{qty(rows.reduce((s, r) => s + r.quantity, 0))}</NavLink></td><td className="num"><NavLink to={ordersLink()}>{qty(rows.reduce((s, r) => s + r.returnedQuantity, 0))}</NavLink></td><td className="num"><NavLink to={ordersLink()}>{qty(totalMachines)}</NavLink></td><td className="num"><NavLink to={ordersLink()}>{qty(totalShipped)}</NavLink></td><td className="num"><NavLink to={ordersLink()}>{qty(Math.max(0, rows.reduce((s, r) => s + r.quantity, 0) - totalShipped))}</NavLink></td><td /></tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="panel">
          <div className="toolbar no-print">
            <label className="check-field"><input type="checkbox" checked={dealersOnly} onChange={(e) => setDealersOnly(e.target.checked)} /> Yalnızca bayileri göster</label>
            <span>{dealerBlocks.length} cari</span>
          </div>
          {dealerBlocks.length ? (
            <div className="table-wrap">
              <table className="report-table">
                <thead><tr><th>{dealersOnly ? "Bayi" : "Cari"} / model</th><th className="num">Sipariş</th><th className="num">İade</th><th className="num">Net adet</th><th className="num">Teslim edilen (brüt)</th><th className="num">Teslim bekleyen</th><th className="num">Net tutar (TL)</th></tr></thead>
                <tbody>
                  {dealerBlocks.map((block) => (
                    <DealerBlock key={block.code} block={block} ordersLink={ordersLink}/>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-inline"><span>{dealersOnly ? "Bu dönemde bayi olarak işaretli carilerden makine siparişi yok. Carinin türlerinde “Bayi” seçili olmalı." : "Kayıt yok."}</span></div>
          )}
        </section>
      )}
    </>
  );
}

function ReportGroup({ group, products, ordersLink }: { ordersLink:(customerId?:number,productId?:number,productGroup?:string)=>string; group: string; products: { productId:number; productName: string; model?: string; quantity: number; returned: number; shipped: number; customers: Set<number> }[] }) {
  const sum = (pick: (p: (typeof products)[number]) => number) => products.reduce((total, p) => total + pick(p), 0);
  return (
    <>
      <tr className="report-group"><td>{group}</td><td className="num"><NavLink to={ordersLink(undefined,undefined,group)}>{qty(sum((p) => p.quantity))}</NavLink></td><td className="num"><NavLink to={ordersLink(undefined,undefined,group)}>{qty(sum((p) => p.returned))}</NavLink></td><td className="num"><NavLink to={ordersLink(undefined,undefined,group)}>{qty(sum((p) => p.quantity - p.returned))}</NavLink></td><td className="num"><NavLink to={ordersLink(undefined,undefined,group)}>{qty(sum((p) => p.shipped))}</NavLink></td><td className="num"><NavLink to={ordersLink(undefined,undefined,group)}>{qty(Math.max(0, sum((p) => p.quantity - p.shipped)))}</NavLink></td><td /></tr>
      {products.map((p) => (
        <tr key={p.productId}>
          <td className="indent"><b><RecordLink kind="product" id={p.productId}>{p.productName}</RecordLink></b>{p.model && <small>{p.model}</small>}</td>
          <td className="num"><NavLink to={ordersLink(undefined,p.productId)}>{qty(p.quantity)}</NavLink></td>
          <td className="num">{p.returned ? <NavLink to={ordersLink(undefined,p.productId)}>{qty(p.returned)}</NavLink> : "—"}</td>
          <td className="num strong"><NavLink to={ordersLink(undefined,p.productId)}>{qty(p.quantity - p.returned)}</NavLink></td>
          <td className="num"><NavLink to={ordersLink(undefined,p.productId)}>{qty(p.shipped)}</NavLink></td>
          <td className="num"><NavLink to={ordersLink(undefined,p.productId)}>{qty(Math.max(0, p.quantity - p.shipped))}</NavLink></td>
          <td className="num"><NavLink to={ordersLink(undefined,p.productId)}>{p.customers.size}</NavLink></td>
        </tr>
      ))}
    </>
  );
}

function DealerBlock({ block,ordersLink }: { ordersLink:(customerId?:number,productId?:number,productGroup?:string)=>string; block: { name: string; code: string; city?: string; isDealer: boolean; total: number; lines: ReportRow[] } }) {
  return (
    <>
      <tr className="report-group">
        <td><RecordLink kind="customer" id={block.lines[0]?.customerId}>{block.name}</RecordLink><small>{[block.code, block.city, block.isDealer ? "Bayi" : null].filter(Boolean).join(" · ")}</small></td>
        <td className="num"><NavLink to={ordersLink(block.lines[0]?.customerId)}>{qty(block.lines.reduce((s, l) => s + l.quantity, 0))}</NavLink></td>
        <td className="num"><NavLink to={ordersLink(block.lines[0]?.customerId)}>{qty(block.lines.reduce((s, l) => s + l.returnedQuantity, 0))}</NavLink></td>
        <td className="num"><NavLink to={ordersLink(block.lines[0]?.customerId)}>{qty(block.total)}</NavLink></td>
        <td className="num"><NavLink to={ordersLink(block.lines[0]?.customerId)}>{qty(block.lines.reduce((s, l) => s + l.shippedQuantity, 0))}</NavLink></td>
        <td className="num"><NavLink to={ordersLink(block.lines[0]?.customerId)}>{qty(block.lines.reduce((sum,line)=>sum+Math.max(0,line.quantity-line.shippedQuantity),0))}</NavLink></td>
        <td className="num"><NavLink to={ordersLink(block.lines[0]?.customerId)}>{money(block.lines.reduce((s, l) => s + l.tryTotal, 0))}</NavLink></td>
      </tr>
      {block.lines.map((line) => (
        <tr key={line.productId}>
          <td className="indent"><b><RecordLink kind="product" id={line.productId}>{line.productName}</RecordLink></b><small>{[line.productGroup, line.model].filter(Boolean).join(" · ")}</small></td>
          <td className="num"><NavLink to={ordersLink(line.customerId,line.productId)}>{qty(line.quantity)}</NavLink></td>
          <td className="num">{line.returnedQuantity ? <NavLink to={ordersLink(line.customerId,line.productId)}>{qty(line.returnedQuantity)}</NavLink> : "—"}</td>
          <td className="num strong"><NavLink to={ordersLink(line.customerId,line.productId)}>{qty(line.quantity - line.returnedQuantity)}</NavLink></td>
          <td className="num"><NavLink to={ordersLink(line.customerId,line.productId)}>{qty(line.shippedQuantity)}</NavLink></td>
          <td className="num"><NavLink to={ordersLink(line.customerId,line.productId)}>{qty(Math.max(0,line.quantity-line.shippedQuantity))}</NavLink></td>
          <td className="num"><NavLink to={ordersLink(line.customerId,line.productId)}>{money(line.tryTotal)}</NavLink></td>
        </tr>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Sipariş iadesi                                                      */
/* ------------------------------------------------------------------ */

export function SaleReturnPanel({ data, canReturn, onDone }: { data: SaleDoc; canReturn: boolean; onDone: (message: string) => void }) {
  const s = data.sale;
  const returnable = data.items.map((item) => ({ ...item, available: Math.max(0, Number(((item.deliveredQuantity||0) - item.returnedQuantity).toFixed(4))) }));
  const anyReturnable = returnable.some((item) => item.available > 0);
  const approved = ["APPROVED", "COMPLETED"].includes(s.status);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = returnable.filter((item) => (quantities[item.id] || 0) > 0);
  const refund = returnTotal(selected.map(item=>({lineTotal:item.lineTotal,quantity:item.quantity,returnQuantity:quantities[item.id]})));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ message: string }>(`/sales/${s.id}/returns`, {
        method: "POST",
        body: JSON.stringify({ returnDate: date, reason, items: selected.map((item) => ({ saleItemId: item.id, quantity: quantities[item.id] })) }),
      });
      setOpen(false);
      setQuantities({});
      setReason("");
      onDone(result.message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!approved && !data.returns.length) return null;
  return (
    <section className="panel sale-returns">
      <div className="panel-title">
        <h2>İadeler</h2>
        {canReturn && approved && !open && (
          <button type="button" className="mini-btn" disabled={!anyReturnable} title={anyReturnable ? "" : "İade yalnızca teslim edilmiş ürünler için alınabilir."} onClick={() => setOpen(true)}>
            <Undo2 /> İade al
          </button>
        )}
      </div>
      {approved && !anyReturnable && !data.returns.length && (
        <p className="info-note pad">Bu siparişte iade alınabilecek ürün yok. İade yalnızca teslim edilmiş miktar için yapılabilir.</p>
      )}
      {open && (
        <form className="return-form" onSubmit={submit}>
          <div className="form-grid">
            <label className="field"><span>İade tarihi</span><input type="date" required value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} /></label>
            <label className="field wide"><span>İade nedeni</span><input required minLength={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Örn. Hasarlı teslim, yanlış model…" /></label>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Ürün</th><th className="num">Teslim edilen</th><th className="num">Önceki iade</th><th className="num">İade adedi</th></tr></thead>
              <tbody>
                {returnable.map((item) => (
                  <tr key={item.id}>
                    <td><b>{item.name}</b><small>{item.code}</small><TrailerDetails raw={item.trailerConfigJson}/></td>
                    <td className="num">{qty(item.deliveredQuantity||0)}</td>
                    <td className="num">{qty(item.returnedQuantity)}</td>
                    <td className="num">
                      <input className="qty-input" type="number" min="0" max={item.available} step="any" disabled={!item.available} value={quantities[item.id] || ""} placeholder={item.available ? `en fazla ${qty(item.available)}` : "—"} onChange={(e) => setQuantities({ ...quantities, [item.id]: Math.min(item.available, Math.max(0, Number(e.target.value))) })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="return-summary">
            <span>Cariye alacak olarak işlenecek tutar (KDV dahil)</span>
            <b>{money(refund, s.currency)}</b>
          </div>
          <p className="info-note">İade onaylandığında tutar {s.customerName} carisine alacak olarak işlenir. Cari zaten ödediyse bu tutar avans olarak kalır; bu işlem nakit ödeme yapmaz, cari alacak kaydı oluşturur.</p>
          {error && <div className="error-box">{error}</div>}
          <div className="head-actions">
            <button type="button" className="mini-btn" onClick={() => setOpen(false)} disabled={busy}>Vazgeç</button>
            <button className="primary-btn" disabled={busy || !selected.length || reason.trim().length < 3}>{busy ? "Kaydediliyor…" : "İadeyi kaydet"}</button>
          </div>
        </form>
      )}
      {data.returns.length > 0 && (
        <div className="compact-list">
          {data.returns.map((r) => (
            <div key={r.id}>
              <span>
                <b>{r.number} · {longDate(r.returnDate)}</b>
                <small>{r.items.map((item) => `${qty(item.quantity)} ${item.unit} ${item.name}`).join(", ")} — {r.reason}</small>
              </span>
              <strong>{money(r.grandTotal, r.currency)}<small>{r.createdBy}</small></strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Onaylı sipariş revizyonu                                            */
/* ------------------------------------------------------------------ */

type PlanRow = { accountAmount?:number; paymentType: string; dueDate: string; amount: number };
const planTypeLabels: Record<string, string> = { CASH: "Nakit", CREDIT_CARD: "Kredi kartı", BANK_TRANSFER: "Havale / EFT", OPEN_ACCOUNT: "Evraksız alacak", CHECK: "Çek", PROMISSORY_NOTE: "Senet" };
const settlementLabels: Record<string, string> = {
  CASH: "Nakit",
  CREDIT_CARD: "Kredi kartı",
  REPLAN: "Ödeme planı değiştirildi",
  OPEN_ACCOUNT: "Açık cari (Tahsilatlar'dan alınacak)",
  BANK_TRANSFER: "Vadeli havale / EFT",
  CHECK: "Çek",
  PROMISSORY_NOTE: "Senet",
  NONE: "—",
};
const addDays = (iso:string,days:number) => addBusinessDays(iso,days);

type AmendLine = { trailerConfig?:import("./trailerConfigurations").TrailerInput; key: string; saleItemId?: number; productId: number; name: string; detail: string; quantity: number; unitPrice: number; vatRate: number; shipped: number; returned: number; original?: { quantity: number; lineTotal: number } };

export function SaleAmendPanel({ data, canAmend, onDone }: { data: SaleDoc; canAmend: boolean; onDone: (message: string) => void }) {
  const guard=useUnsavedChanges();
  const s = data.sale;
  const approved = ["APPROVED", "COMPLETED"].includes(s.status);
  const [open, setOpen] = useState(false);
  const [lines, setStoredLines] = useState<AmendLine[]>([]);
  const setLines:typeof setStoredLines=(value)=>{guard.markDirty();setStoredLines(value);};
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(todayIso());
  const [settlement, setSettlement] = useState("OPEN_ACCOUNT");
  const [dueDate, setDueDate] = useState(addDays(todayIso(), 30));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Ödeme planını değiştirme: ödenmemiş ve evrakı teslim alınmamış vadeler iptal edilip yeni plan kurulur.
  const [planMode, setPlanMode] = useState<"KEEP" | "REPLAN">("KEEP");
  const [exportPlan,setExportPlan]=useState<ForeignTerms>(()=>s.foreignPaymentTerms?JSON.parse(s.foreignPaymentTerms):defaultForeignTerms());
  const [plan, setStoredPlan] = useState<PlanRow[]>([]);
  const setPlan:typeof setStoredPlan=(value)=>{guard.markDirty();setStoredPlan(value);};
  const [planCount, setPlanCount] = useState(1);
  const [creditExcess,setCreditExcess]=useState(false);
  const amendments = data.amendments || [];
  const pendingRevision = data.revisionRequests?.some(r=>r.status==="PENDING");
  const replaceable = data.schedule.filter((x) => x.sequenceNo > 0 && ["PLANNED", "INSTRUMENT_CREATED"].includes(x.status) && x.paidAmount < 0.005 && ["CASH", "CREDIT_CARD", "BANK_TRANSFER", "OPEN_ACCOUNT", "CHECK", "PROMISSORY_NOTE"].includes(x.paymentType) && (!x.instrumentId || x.instrumentStatus === "PLANNED"));
  const fixedRows = data.schedule.filter((x) => x.sequenceNo > 0 && !replaceable.includes(x) && x.status !== "PAID");
  const openTotal = Number(replaceable.reduce((t, x) => t + x.amount, 0).toFixed(2));

  const start = () => {
    guard.allowLeave();
    setStoredLines(data.items.map((item) => ({
      trailerConfig:trailerInput(item.trailerConfigJson),key: `item-${item.id}`, saleItemId: item.id, productId: item.productId, name: item.name, detail: [item.model, item.code].filter(Boolean).join(" · "),
      quantity: item.quantity, unitPrice: item.lineTotal / item.quantity, vatRate: s.isForeign?0:item.vatRate,
      shipped: item.shippedQuantity, returned: item.returnedQuantity, original: { quantity: item.quantity, lineTotal: item.lineTotal },
    })));
    setCreditExcess(false);setReason(""); setError(""); setSearch(""); setSettlement("OPEN_ACCOUNT"); setDate(todayIso()); setDueDate(addDays(todayIso(), 30));
    setPlanMode(s.foreignPaymentTerms?"REPLAN":"KEEP");if(s.foreignPaymentTerms)setExportPlan(JSON.parse(s.foreignPaymentTerms)); setStoredPlan(replaceable.map((x) => ({ paymentType: x.paymentType, dueDate: x.dueDate, amount: x.amount }))); setPlanCount(Math.max(1, replaceable.length));
    setOpen(true);
    if (!products.length) api<Product[]>("/products").then(setProducts).catch((e) => setError(e.message));
  };

  const lineTotal = (l: AmendLine) => Number((l.unitPrice * l.quantity).toFixed(2));
  const newTotal = Number(lines.reduce((sum, l) => sum + lineTotal(l), 0).toFixed(2));
  const difference = Number((newTotal - s.grandTotal).toFixed(2));
  // Sunucudaki hesapla aynı: siparişin plana bağlanmamış ödenmemiş kısmı (bkz. paymentPlanTarget).
  const fixedPlanned = data.schedule.filter((x) => x.sequenceNo > 0 && x.status!=="CANCELLED" && !replaceable.includes(x)).reduce((t, x) => t + x.amount - (x.accountAmount||0), 0);
  const returnedTotal = (data.returns || []).reduce((t, r) => t + r.grandTotal, 0);
  const planTarget = Number(Math.max(0, ["CASH", "CREDIT_CARD"].includes(s.paymentMethod) ? openTotal + difference : newTotal - s.downPayment - s.advanceAmount - returnedTotal - fixedPlanned - (s.implicitPaymentAmount||0)).toFixed(2));
  const planTotal = Number(plan.reduce((t, x) => t + x.amount, 0).toFixed(2));
  const planMismatch = planMode === "REPLAN" && plan.length > 0 && Math.round(planTotal * 100) !== Math.round(planTarget * 100);
  const accountExcess=Number(Math.max(0,planTotal-planTarget).toFixed(2));
  const planInvalid = !s.foreignPaymentTerms && planMode === "REPLAN" && ((planMismatch && !(accountExcess>0&&creditExcess&&!s.isForeign)) || plan.some((x) => x.amount <= 0 || !x.dueDate || x.dueDate < date) || (!plan.length && planTarget > 0.009 && !replaceable.length));
  const distribute = (count: number) => {
    guard.markDirty();
    const types=distributedPaymentTypes(plan,count);
    const n=types.length;setPlanCount(n);
    const base = Math.floor((planTarget / n) * 100) / 100;
    const firstDue = plan[0]?.dueDate && plan[0].dueDate >= date ? plan[0].dueDate : addDays(date, 30);
    setPlan(Array.from({ length: n }, (_, i) => ({
      paymentType: types[i],
      dueDate: plan[i]?.dueDate && plan[i].dueDate >= date && i < plan.length ? plan[i].dueDate : addDays(firstDue, 30 * i),
      amount: i === n - 1 ? Number((planTarget - base * i).toFixed(2)) : base,
    })));
  };
  const patchPlan = (index: number, change: Partial<PlanRow>) => setPlan((cur) => cur.map((x, i) => (i === index ? { ...x, ...change } : x)));
  const changed = lines.some((l) => !l.original || l.quantity !== l.original.quantity || Math.abs(lineTotal(l) - l.original.lineTotal) > 0.009 || l.vatRate !== data.items.find(x=>x.id===l.saleItemId)?.vatRate);
  const invalid = lines.find((l) => l.quantity < l.shipped || (l.quantity > 0 && l.unitPrice <= 0));
  const kindOk = (p: Product) => !p.exportConfigOnly && (s.orderKind === "SPARE_PART" ? p.partCategory !== "MACHINE" : p.partCategory === "MACHINE");
  const words = search.trim().toLocaleLowerCase("tr-TR").split(/\s+/).filter(Boolean);
  const hits = words.length
    ? products.filter((p) => kindOk(p) && !lines.some((l) => l.productId === p.id) && words.every((w) => `${p.name} ${p.code} ${p.manufacturerModel || ""} ${p.productGroup || ""}`.toLocaleLowerCase("tr-TR").includes(w))).slice(0, 8)
    : [];
  const addProduct = (p: Product) => {
    guard.markDirty();
    const vat = s.isForeign?0:(VAT_RATES as readonly number[]).includes(p.vatRate) ? p.vatRate : 20;
    const net = s.currency === "TRY" ? p.unitPrice : p.unitPrice / s.exchangeRate;
    setLines((cur) => [...cur, { key: `new-${p.id}`, productId: p.id, name: p.name, detail: [p.manufacturerModel, p.productGroup].filter(Boolean).join(" · ") || p.code, quantity: 1, unitPrice: p.manualPrice ? 0 : Number((net * (1 + vat / 100)).toFixed(2)), vatRate: vat, shipped: 0, returned: 0 }]);
    setSearch("");
  };
  const patch = (key: string, change: Partial<AmendLine>) => setLines((cur) => cur.map((l) => (l.key === key ? { ...l, ...change } : l)));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<{ message: string }>(`/sales/${s.id}/amendments`, {
        method: "POST",
        body: JSON.stringify({
          amendmentDate: date, reason,
          items: lines.filter((l) => l.saleItemId || l.quantity > 0).map((l) => ({ trailerConfig:l.trailerConfig,saleItemId: l.saleItemId, productId: l.productId, quantity: l.quantity, unitPrice: l.unitPrice, vatRate: s.isForeign?0:l.vatRate })),
          settlement: planMode === "KEEP" && difference > 0 ? settlement : "OPEN_ACCOUNT",
          settlementDueDate: planMode === "KEEP" && difference > 0 && settlement !== "OPEN_ACCOUNT" ? dueDate : undefined,
          foreignPaymentTerms:s.foreignPaymentTerms?exportPlan:undefined,
          overpaymentPolicy:!s.isForeign&&accountExcess>0&&creditExcess?"CREDIT_BALANCE":undefined,
          paymentPlan: !s.foreignPaymentTerms&&planMode === "REPLAN" ? plan : undefined,
        }),
      });
      guard.allowLeave();setOpen(false);
      onDone(result.message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!approved && !amendments.length) return null;
  return (
    <section className="panel sale-amend">
      <UnsavedChangesDialog guard={guard}/>
      <div className="panel-title">
        <h2>Sipariş revizyonları</h2>
        {canAmend && approved && !open && !pendingRevision && <button type="button" className="mini-btn" onClick={start}><PencilLine /> Siparişi / ödeme şeklini revize et</button>}
      </div>
      <RevisionRequests requests={data.revisionRequests||[]}/>
      {open && !pendingRevision && (
        <form className="amend-form" onSubmit={submit} onChange={guard.markDirty}>
          <p className="info-note">Miktar ve fiyatları değiştirin, ürün ekleyin veya çıkarın. {s.isForeign?"Yurt dışı siparişinde KDV uygulanmaz.":"Fiyatlar KDV dahildir."} Sevk edilmiş miktarın altına inilemez (azaltmak için iade kullanın). {s.approvalRequired===0?"Değişiklikler kaydettiğinizde uygulanır.":"Değişiklikler farklı bir yöneticinin onayına gönderilir. Onaylanana kadar sipariş ve cari değişmez."}</p>
          {Boolean(s.isForeign)&&s.orderKind==='MACHINE'&&<TrailerConfigurator products={products} onAdd={(p,input)=>setLines(rows=>[...rows,{key:crypto.randomUUID(),productId:p.id,name:p.name,detail:p.manufacturerModel||p.code,quantity:1,unitPrice:0,vatRate:0,shipped:0,returned:0,trailerConfig:input}])}/>}
          <div className="table-wrap">
            <table className="amend-table">
              <thead><tr><th>Ürün</th><th className="num">Sevk edilen</th><th>Miktar</th><th>{s.isForeign?"Birim fiyat":"Birim fiyat (KDV dahil)"}</th>{!s.isForeign&&<th>KDV</th>}<th className="num">Tutar</th><th /></tr></thead>
              <tbody>
                {lines.map((l) => {
                  const removed = l.quantity === 0;
                  const changedLine = !l.original || l.quantity !== l.original.quantity || Math.abs(lineTotal(l) - l.original.lineTotal) > 0.009;
                  return (
                    <tr key={l.key} className={removed ? "muted-row" : changedLine ? "changed-row" : ""}>
                      <td><b><RecordLink kind="product" id={l.productId}>{l.name}</RecordLink></b>{l.trailerConfig&&<details><summary>Römork donanımı</summary><TrailerOptions profile={trailerProfiles.find(p=>p.id===l.trailerConfig!.profileId)!} value={l.trailerConfig} onChange={v=>patch(l.key,{trailerConfig:v})} disabled={l.shipped>0||l.returned>0}/></details>}<small>{l.detail}{!l.original ? " · yeni kalem" : l.original.quantity !== l.quantity ? ` · önce ${qty(l.original.quantity)}` : ""}</small></td>
                      <td className="num">{l.original ? qty(l.shipped) : "—"}</td>
                      <td><input className="qty-input" type="number" min={l.shipped} step="1" value={l.quantity} onChange={(e) => patch(l.key, { quantity: Math.max(0, Number(e.target.value)) })} aria-label={`${l.name} miktarı`} />{l.quantity < l.shipped && <small className="danger-text">En az {qty(l.shipped)}</small>}</td>
                      <td><MoneyInput currency={s.currency} value={l.unitPrice} invalid={l.quantity > 0 && l.unitPrice <= 0} onChange={(v) => patch(l.key, { unitPrice: v })} /></td>
                      {!s.isForeign&&<td><select value={l.vatRate} onChange={(e) => patch(l.key, { vatRate: Number(e.target.value) })}>{VAT_RATES.map((r) => <option key={r} value={r}>%{r}</option>)}</select></td>}
                      <td className="num"><b>{money(lineTotal(l), s.currency)}</b></td>
                      <td>{l.original ? <button type="button" className="mini-btn" disabled={l.shipped > 0 || l.returned > 0 || removed} title={l.shipped > 0 ? "Sevk edilmiş kalem çıkarılamaz" : "Kalemi çıkar"} onClick={() => patch(l.key, { quantity: 0 })}><X /></button> : <button type="button" className="mini-btn" title="Kalemi kaldır" onClick={() => setLines((cur) => cur.filter((x) => x.key !== l.key))}><X /></button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="amend-add">
            <label className="search-input"><Plus /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={s.orderKind === "SPARE_PART" ? "Parça ekle: kod veya ad yazın" : "Ürün ekle: model veya ad yazın (ör. silaj)"} /></label>
            {hits.length > 0 && <div className="amend-hits">{hits.map((p) => <button type="button" key={p.id} onClick={() => addProduct(p)}><b>{p.name}</b><small>{[p.manufacturerModel, p.productGroup, p.code].filter(Boolean).join(" · ")}</small></button>)}</div>}
            {words.length > 0 && !hits.length && <small className="muted-note">Eşleşen ürün yok.</small>}
          </div>
          <div className="amend-summary">
            <div><small>Önceki toplam</small><b>{money(s.grandTotal, s.currency)}</b></div>
            <div><small>Yeni toplam</small><b>{money(newTotal, s.currency)}</b></div>
            <div className={difference > 0.009 ? "diff-up" : difference < -0.009 ? "diff-down" : ""}>
              <small>Fark</small>
              <b>{difference > 0 ? "+" : difference < 0 ? "−" : ""}{money(Math.abs(difference), s.currency)}</b>
              <span>{difference > 0.009 ? "Bayiden alınacak ek tutar (cariye borç)" : difference < -0.009 ? "Bayiye alacak / avans olarak işlenir" : "Tutar değişmiyor"}</span>
            </div>
          </div>
          {s.foreignPaymentTerms?<><p className="info-note">Bu plan yalnızca yeniden düzenlenebilen, tahsil edilmemiş kısım içindir. Kısmen veya tamamen ödenmiş bölümler korunur. İadeler ve avans dikkate alınır. Yüzdeler aşağıdaki kalan tutara uygulanır.</p><ForeignPaymentEditor value={exportPlan} onChange={setExportPlan} total={planTarget} currency={s.currency} advance={0}/></>:<>
          <div className="amend-plan-mode">
            <b>Ödeme</b>
            <div className="chip-filters">
              <button type="button" className={planMode === "KEEP" ? "active" : ""} onClick={() => setPlanMode("KEEP")}>Ödeme planı aynı kalsın</button>
              <button type="button" className={planMode === "REPLAN" ? "active" : ""} onClick={() => { setPlanMode("REPLAN"); if (!plan.length && planTarget > 0) setPlan([{ paymentType: "CHECK", dueDate: addDays(date, 30), amount: planTarget }]); }}>Ödeme şeklini / planını değiştir</button>
            </div>
          </div>
          {planMode === "KEEP" && difference > 0.009 && (
            <div className="amend-settlement">
              <b>Fark nasıl ödenecek?</b>
              <div className="chip-filters">{["OPEN_ACCOUNT", "CASH", "CREDIT_CARD", "BANK_TRANSFER", "CHECK", "PROMISSORY_NOTE"].map((v) => <button type="button" key={v} className={settlement === v ? "active" : ""} onClick={() => setSettlement(v)}>{settlementLabels[v]}</button>)}</div>
              {settlement !== "OPEN_ACCOUNT" && <label className="field"><span>Vade tarihi</span><input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>}
              <small className="muted-note">{settlement === "OPEN_ACCOUNT" ? "Fark cari bakiyeye eklenir; ödeme gelince Tahsilatlar ekranından girilir." : ["CASH", "CREDIT_CARD", "BANK_TRANSFER"].includes(settlement) ? "Seçilen yöntemle ödeme planı eklenir; tahsilat Tahsilatlar ekranından kaydedilir." : "Ödeme planına eklenir ve Çek ve Senetler ekranında planlı evrak oluşur."}</small>
            </div>
          )}
          {planMode === "REPLAN" && (
            <div className="amend-replan">
              <div className="replan-summary">
                <div><small>İptal edilip yeniden planlanacak vadeler</small><b>{money(openTotal, s.currency)}</b><span>{replaceable.length ? replaceable.map((x) => `${planTypeLabels[x.paymentType] || x.paymentType} ${longDate(x.dueDate)}`).join(" · ") : "Açık vade yok"}</span></div>
                {Math.abs(difference) > 0.009 && <div><small>Revizyon farkı</small><b>{difference > 0 ? "+" : "−"}{money(Math.abs(difference), s.currency)}</b></div>}
                <div className="target"><small>Siparişin ödenmemiş kısmı · yeni plan toplamı</small><b>{money(planTarget, s.currency)}</b>{Math.abs(planTarget - openTotal - difference) > 0.009 && <span>Önceki plan siparişle uyuşmuyordu; yeni plan güncel tutara göre kurulur.</span>}</div>
              </div>
              {fixedRows.length > 0 && <p className="muted-note">Değişmeyecek: {fixedRows.map((x) => `${planTypeLabels[x.paymentType] || x.paymentType} ${longDate(x.dueDate)} ${money(x.amount - x.paidAmount, x.currency)}${x.instrumentStatus && x.instrumentStatus !== "PLANNED" ? " (evrak teslim alındı)" : x.paidAmount > 0 ? " (kısmen ödendi)" : ""}`).join(" · ")}</p>}
              {(planTarget > 0.009 || !s.isForeign) && (
                <>
                  <div className="replan-tools">
                    <PaymentMethods selected={Array.from(new Set(plan.map(row=>row.paymentType)))} onAdd={type=>setPlan(rows=>addPaymentMethod(rows,type,addDays(date,30),Math.max(0,Number((planTarget-planTotal).toFixed(2)))))} onRemove={type=>setPlan(rows=>removePaymentMethod(rows,type))} disabled={plan.length>=24}/>
                    <label className="field"><span>Taksit sayısı</span><input type="number" min={1} max={24} value={planCount} onChange={(e) => setPlanCount(Number(e.target.value))} /></label>
                    <button type="button" className="mini-btn" onClick={() => distribute(planCount)}>Seçili yöntemleri koruyarak eşit dağıt</button>
                  </div>
                  <div className="replan-rows">
                    {plan.map((row, i) => (
                      <div key={i}>
                        <span className="row-no">{i + 1}.</span>
                        <select value={row.paymentType} onChange={(e) => patchPlan(i, { paymentType: e.target.value })} aria-label={`${i + 1}. ödeme şekli`}>{["CASH", "CREDIT_CARD", "BANK_TRANSFER", "OPEN_ACCOUNT", "CHECK", "PROMISSORY_NOTE"].map((t) => <option key={t} value={t}>{planTypeLabels[t]}</option>)}</select>
                        <input type="date" min={date} value={row.dueDate} onChange={(e) => patchPlan(i, { dueDate: e.target.value })} aria-label={`${i + 1}. vade`} />
                        <MoneyInput currency={s.currency} value={row.amount} invalid={row.amount <= 0} onChange={(v) => patchPlan(i, { amount: v })} />
                        <button type="button" className="mini-btn" title="Satırı sil" onClick={() => setPlan((cur) => cur.filter((_, j) => j !== i))}><X /></button>
                      </div>
                    ))}
                    <button type="button" className="mini-btn" disabled={plan.length>=24} onClick={() => setPlan((cur) => [...cur, { paymentType: cur[cur.length - 1]?.paymentType || "CHECK", dueDate: addDays(cur[cur.length - 1]?.dueDate || date, 30), amount: Math.max(0, Number((planTarget - planTotal).toFixed(2))) }])}><Plus /> Vade ekle</button>
                  </div>
                  <p className={planMismatch ? "danger-text" : "muted-note"}>Plan toplamı {money(planTotal, s.currency)}{planMismatch ? ` · ${money(Math.abs(planTarget - planTotal), s.currency)} ${planTotal < planTarget ? "eksik" : "fazla"}` : " · tutuyor"}{!plan.length ? " · plan boş: tutar açık cariye kalır" : ""}</p>
                  {!s.isForeign&&accountExcess>0&&<div className="info-note"><b>{money(accountExcess,s.currency)} sipariş tutarını aşıyor.</b><label className="export-check"><input type="checkbox" checked={creditExcess} onChange={e=>{guard.markDirty();setCreditExcess(e.target.checked);}}/>Fazla kısmı bu carinin önceki / diğer borçlarına uygula; borçtan artan tutar cari alacak/avans olarak kalsın.</label><p>Siparişin ürün toplamı değişmez. Planlanan nakit, kart, havale, çek ve senetler tek başına tahsilat değildir. Cari borcu gerçek tahsilat veya evrak teslim alındığında düşer. Onaya gönderirken tutar ve gerekçeyi kontrol edeceksiniz. Çek/senedi fiziksel olarak aldıysanız, onay sonrasında Çek ve Senetler ekranından teslim alma kaydını da yapın; açıklamaya “alındı” yazmak teslim kaydı oluşturmaz.</p></div>}
                  {plan.some((x) => x.dueDate < date) && <small className="danger-text replan-warning">Bazı vadeler revizyon tarihinden ({longDate(date)}) önce; bu satırlara yeni vade tarihi girin.</small>}
                </>
              )}
              <small className="muted-note">Eski vadeler ve henüz teslim alınmamış çek/senetler iptal edilir; yeni çek/senetler Çek ve Senetler ekranında planlı evrak olarak oluşur. Teslim alınmış evrak ve ödenmiş vadeler değişmez.</small>
            </div>
          )}
          </>}
          <div className="form-grid">
            <label className="field"><span>Revizyon tarihi</span><input type="date" required max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label className="field wide"><span>Revizyon nedeni</span><input required minLength={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Örn. Bayi 10 tamburlu yerine 8 tamburlu + 2 silaj istedi" /></label>
          </div>
          {error && <div className="error-box">{error}</div>}
          <div className="head-actions">
            <button type="button" className="mini-btn" onClick={() => {if(guard.dirty&&!window.confirm("Kaydedilmemiş revizyon değişiklikleri silinsin mi?"))return;guard.allowLeave();setOpen(false);}} disabled={busy}>Vazgeç</button>
            <button className="primary-btn" disabled={busy || (!changed && planMode !== "REPLAN") || Boolean(invalid) || planInvalid || reason.trim().length < 3 || !lines.some((l) => l.quantity > 0)}>{busy ? "Kaydediliyor…" : s.approvalRequired===0?"Revizyonu uygula":"Revizyonu onaya gönder"}</button>
          </div>
        </form>
      )}
      {(s.overpaymentAmount||0)>0&&<p className="info-note">Ödeme planındaki {money(s.overpaymentAmount!,s.currency)} sipariş dışı cari borç/alacak içindir. Tahsil edilmemiş plan bakiye düşürmez; teslim alınmış çek/senet ve tahsilatlar cari hesap hareketlerinden izlenir.</p>}
      {!open && !amendments.length && <p className="info-note pad">Bu sipariş henüz revize edilmedi.{canAmend ? " Bayi kalem veya fiyat değişikliği isterse “Siparişi revize et” ile güncelleyin; kayıtlı onay kuralına göre işlem yapılır." : ""}</p>}
      {amendments.length > 0 && (
        <div className="compact-list amend-history">
          {amendments.map((a) => (
            <div key={a.id}>
              <span>
                <b>{a.number} · {longDate(a.amendmentDate)} · {a.createdBy}</b>
                <small>{a.reason}</small>
                {(a.paymentPlan?.accountExcess||0)>0&&<small>Önceki/diğer cari borçlara ayrılan: {money(a.paymentPlan!.accountExcess!,a.currency)}. Tahsilat/evrak teslimi ayrıca izlenir.</small>}
                {a.paymentPlan && <small>Ödeme planı: {a.paymentPlan.replaced.length ? a.paymentPlan.replaced.map((x) => `${planTypeLabels[x.paymentType] || x.paymentType} ${money(x.amount, a.currency)}`).join(", ") : "açık cari"} → {a.paymentPlan.plan.length ? a.paymentPlan.plan.map((x) => `${planTypeLabels[x.paymentType] || x.paymentType} ${shortDate(x.dueDate)} ${money(x.amount, a.currency)}`).join(", ") : "açık cari"}</small>}
                <small>{a.changes.map((c) => c.oldQuantity === 0 ? `+ ${qty(c.newQuantity)} ${c.product}` : c.newQuantity === 0 ? `− ${c.product} çıkarıldı` : c.oldQuantity !== c.newQuantity ? `${c.product}: ${qty(c.oldQuantity)} → ${qty(c.newQuantity)}` : c.oldConfig!==c.newConfig ? `${c.product}: donanım değiştirildi` : `${c.product}: fiyat ${money(c.oldTotal, a.currency)} → ${money(c.newTotal, a.currency)}`).join(" · ")}</small>
                {a.changes.filter(c=>c.oldConfig!==c.newConfig&&(c.oldConfig||c.newConfig)).map((c,i)=><div key={i}><b>{c.product} · Donanım değişikliği</b><div>Önceki<TrailerDetails raw={c.oldConfig}/>{!c.oldConfig&&<small>Opsiyon profili yok</small>}</div><div>Yeni<TrailerDetails raw={c.newConfig}/>{!c.newConfig&&<small>Opsiyon profili yok</small>}</div></div>)}
              </span>
              <strong className={a.difference > 0 ? "diff-up" : a.difference < 0 ? "diff-down" : ""}>{a.difference > 0 ? "+" : a.difference < 0 ? "−" : ""}{money(Math.abs(a.difference), a.currency)}<small>{a.settlement === "REPLAN" ? settlementLabels.REPLAN : a.difference > 0 ? settlementLabels[a.settlement] + (a.settlementDueDate ? ` · ${longDate(a.settlementDueDate)}` : "") : `${money(a.previousTotal, a.currency)} → ${money(a.newTotal, a.currency)}`}</small></strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

import {TrailerDetails} from './TrailerConfigurator';
import {companies,type Company} from './companies';
import type { ReactNode } from "react";
import celmakLogo from "./assets/celmak-logo.jpg";
import { statusLabels } from "./types";
import { shipmentQuantityTotals } from "./shipmentQuantities";
const longDate = (value?:string|null) => value ? new Intl.DateTimeFormat("tr-TR", {dateStyle:"long"}).format(new Date(value.length>10 ? value : value+"T12:00:00")) : "Belirtilmedi";
const qty = (value:number) => new Intl.NumberFormat("tr-TR", {maximumFractionDigits:4}).format(value);
export type ShipmentDoc = {
  shipment: { company?:Company;issuerSnapshot?:string|null;id?: number; number: string; status: string; plannedDate: string; actualDate?: string; deliveryAddress: string; vehiclePlate?: string; driverName?: string; dispatchNumber?: string; recipientName?: string; note?: string; saleNumber: string; customerName: string; customerIsTest?: number };
  items: { trailerConfigJson?:string|null;code: string; name: string; unit: string; quantity: number }[];
};

function DocHeader({ title, number, date, extra,company,issuerSnapshot }: {company?:Company;issuerSnapshot?:string|null; title: string; number: string; date: string; extra?: ReactNode }) {
  const issuer=issuerSnapshot?JSON.parse(issuerSnapshot):companies[company||"CELMAK"];
  return (
    <header className="doc-header">
      <div className="doc-brand corporate-doc-brand">
        <>{company==='CELPA'?<strong>ÇELPA</strong>:<img src={celmakLogo} alt="ÇELMAK Tarım Makinaları" />}</>
        {company==='CELPA'?<div className="doc-company-details"><b>{issuer.legalName}</b><span>{issuer.address}</span><span>{issuer.tax}</span></div>:<div className="doc-company-details">
          <b>ÇELMAK TARIM MAKİNALARI TİC. SAN. LTD. ŞTİ.</b>
          <span>Yeni Sanayi Sitesi 48. Sokak No:8 Balıkesir / TÜRKİYE</span>
          <span>T. 0 266 246 28 00-01 · F. 0 266 246 28 02</span>
          <span>www.celmak.com · info@celmak.com</span>
        </div>}
      </div>
      <div className="doc-title">
        <h1>{title}</h1>
        <p><span>No</span><b>{number}</b></p>
        <p><span>Tarih</span><b>{date}</b></p>
        {extra}
      </div>
    </header>
  );
}

export function ShipmentForm({data}:{data:ShipmentDoc}) {
  const sh=data.shipment;
  const totals=shipmentQuantityTotals(data.items);
  return <>
      <DocHeader company={sh.company} issuerSnapshot={sh.issuerSnapshot} title="SEVK FORMU" number={sh.number} date={longDate(sh.actualDate || sh.plannedDate)} extra={<p><span>Sipariş</span><b>{sh.saleNumber}</b></p>} />
      {!!sh.customerIsTest&&<p className="shipment-status-notice"><b>TEST CARİSİ — GERÇEK İŞLEM DEĞİLDİR</b></p>}
      {sh.status !== "DELIVERED" && <p className="shipment-status-notice"><b>{sh.status === "CANCELLED" ? "İPTAL EDİLMİŞ SEVKİYAT" : "SEVKİYAT HENÜZ TESLİM EDİLMEDİ"}</b> · {statusLabels[sh.status] || sh.status}</p>}
      <section className="doc-parties">
        <div>
          <small>TESLİM ALACAK</small>
          <b>{sh.customerName}</b>
          <span>{sh.deliveryAddress}</span>
          {sh.recipientName?.trim() && <span>Teslim alan: {sh.recipientName.trim()}</span>}
        </div>
        <div>
          <small>SEVK BİLGİSİ</small>
          <span>Planlanan tarih: {longDate(sh.plannedDate)}</span>
          {sh.actualDate && <span>Çıkış tarihi: {longDate(sh.actualDate)}</span>}
          <span>Araç plakası: {sh.vehiclePlate?.trim() || "Belirtilmedi"}</span>
          <span>Şoför: {sh.driverName?.trim() || "Belirtilmedi"}</span>
          <span>İrsaliye no: {sh.dispatchNumber?.trim() || "Henüz düzenlenmedi"}</span>
          <span>Durum: {statusLabels[sh.status] || sh.status}</span>
        </div>
      </section>
      <table className="doc-table">
        <thead><tr><th>#</th><th>Ürün</th><th>Kod</th><th className="num">Miktar</th></tr></thead>
        <tbody>
          {data.items.map((item, index) => (
            <tr key={`${item.code}-${index}`}><td>{index + 1}</td><td><b>{item.name}</b><TrailerDetails raw={item.trailerConfigJson} expanded/></td><td>{item.code}</td><td className="num">{qty(item.quantity)} {item.unit}</td></tr>
          ))}
          <tr className="doc-total-row"><td colSpan={3}>Toplam</td><td className="num">{totals.map(row => `${qty(row.quantity)} ${row.unit}`).join(" · ")}</td></tr>
        </tbody>
      </table>
      {sh.note && <p className="doc-note"><b>Not:</b> {sh.note}</p>}
      <section className="doc-signatures three">
        <div><b>TESLİM EDEN</b><strong>{companies[sh.company||"CELMAK"].name}</strong><span>İmza / Kaşe</span></div>
        <div><b>ŞOFÖR</b><strong>{sh.driverName?.trim() || "Ad soyad: ____________________"}</strong><span>İmza</span></div>
        <div><b>TESLİM ALAN</b><strong>{sh.recipientName?.trim() || "Ad soyad: ____________________"}</strong><span>İmza</span></div>
      </section>
  </>;
}

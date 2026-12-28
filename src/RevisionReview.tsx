import {TrailerDetails} from './TrailerConfigurator';
import { money, paymentMethodLabels, statusLabels } from "./types";

export type RevisionPreview = {
  previousTotal: number; newTotal: number; difference: number; currency: string; reason: string;
  changes: {oldConfig?:string|null;newConfig?:string|null;product:string;oldQuantity:number;newQuantity:number;oldTotal:number;newTotal:number;oldVatRate?:number;newVatRate?:number}[];
  items: {name:string;quantity:number;unitPrice:number;vatRate:number;lineTotal:number}[];
  accountExcess?:number;orderPaymentTarget?:number;
  paymentPlan?: {paymentType:string;dueDate:string;amount:number}[];
  settlement: string; settlementDueDate?: string;
};
export type RevisionRequest = {id:number;status:string;createdAt:string;requestedBy:string;decisionReason?:string;preview:RevisionPreview};

export function RevisionReview({preview:p}:{preview:RevisionPreview}) {
  return <div className="revision-review">
    {(p.accountExcess||0)>0&&<p className="info-note"><b>Sipariş dışı cari borç/alacak: {money(p.accountExcess!,p.currency)}</b> · Bu kısım önceki/diğer borçlara ayrıldı. Siparişin ürün toplamını artırmaz. Cari etki yalnızca gerçek ödeme/evrak teslimiyle oluşur.</p>}
    <p><b>Revizyon nedeni:</b> {p.reason}</p>
    <div className="revision-totals"><span>Mevcut toplam <b>{money(p.previousTotal,p.currency)}</b></span><span>Önerilen toplam <b>{money(p.newTotal,p.currency)}</b></span><span>Cari farkı <b>{money(p.difference,p.currency)}</b></span></div>
    {p.changes.length>0&&<div className="table-wrap"><table><thead><tr><th>Ürün</th><th>Eski → yeni miktar</th><th>Eski → yeni toplam</th><th>KDV</th></tr></thead><tbody>{p.changes.map((x,i)=><tr key={i}><td>{x.product}{x.oldConfig!==x.newConfig&&(x.oldConfig||x.newConfig)&&<><small>Önceki donanım</small><TrailerDetails raw={x.oldConfig}/><small>Yeni donanım</small><TrailerDetails raw={x.newConfig}/></>}</td><td>{x.oldQuantity} → {x.newQuantity}</td><td>{money(x.oldTotal,p.currency)} → {money(x.newTotal,p.currency)}</td><td>{x.oldVatRate===undefined?"—":`%${x.oldVatRate} → %${x.newVatRate??0}`}</td></tr>)}</tbody></table></div>}
    <details><summary>Önerilen sipariş içeriğinin tamamı</summary><div className="table-wrap"><table><thead><tr><th>Ürün</th><th>Miktar</th><th>Birim fiyat (KDV dahil)</th><th>KDV</th><th>Toplam</th></tr></thead><tbody>{p.items.map((x,i)=><tr key={i}><td>{x.name}</td><td>{x.quantity}</td><td>{money(x.unitPrice,p.currency)}</td><td>%{x.vatRate}</td><td>{money(x.lineTotal,p.currency)}</td></tr>)}</tbody></table></div></details>
    {p.paymentPlan!==undefined ? <><b>Önerilen yeni ödeme planı</b>{p.paymentPlan.length ? <ul>{p.paymentPlan.map((x,i)=><li key={i}>{paymentMethodLabels[x.paymentType]||x.paymentType} · {x.dueDate} · {money(x.amount,p.currency)}</li>)}</ul>:<p>Kalan tutar açık cari olarak izlenecek.</p>}</> : <p>Mevcut ödeme planı korunur.{p.difference>0?` Ek fark: ${p.settlement==="OPEN_ACCOUNT"?"Açık cari":paymentMethodLabels[p.settlement]||p.settlement}${p.settlementDueDate?` · ${p.settlementDueDate}`:""}.`:""}</p>}
  </div>;
}
export function RevisionRequests({requests}:{requests:RevisionRequest[]}) {
 return <div className="revision-requests">{requests.map(r=><details key={r.id} open={r.status==="PENDING"}><summary>Revizyon #{r.id} · {statusLabels[r.status]||r.status} · {r.requestedBy}</summary>{r.status==="PENDING"&&<p className="info-note">Onay bekliyor. Aşağıdaki değişiklikler henüz uygulanmadı.</p>}{r.decisionReason&&<p>Karar nedeni: {r.decisionReason}</p>}<RevisionReview preview={r.preview}/></details>)}</div>;
}

function formatDate(value:string){return new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Istanbul'}).format(new Date(value.replace(' ','T')+'Z'));}
export type ApprovalHistoryEntry={id:number;status:string;reason?:string;requestedAt:string;decidedAt?:string;decidedBy?:string;decidedByEmail?:string;assignedTo?:string;kind?:string;saleNumber?:string;saleId?:number};
const labels:Record<string,string>={PENDING:'Onay bekliyor',APPROVED:'Onaylandı',REJECTED:'Reddedildi',REVISION_REQUESTED:'Düzeltme istendi'};
export function ApprovalHistory({items}:{items:ApprovalHistoryEntry[]}){
 if(!items.length)return null;
 return <section className="panel pad"><h2>Onay ve karar geçmişi</h2>{items.map(a=><article key={a.id} className="info-note">
 <b>{a.saleId?<a href={`/onaylar/siparis/${a.saleId}`}>{a.saleNumber}</a>:a.kind||'Sipariş'} · {labels[a.status]||a.status}</b>
 <p>Atanan: {a.assignedTo||'Belirtilmemiş'} · Talep: {formatDate(a.requestedAt)}</p>
 {a.decidedAt&&<p>Kararı veren: {a.decidedBy||'Geçmiş kayıtta belirtilmemiş'}{a.decidedByEmail?` (${a.decidedByEmail})`:''} · {formatDate(a.decidedAt)}</p>}
 {a.reason&&<p>Açıklama: {a.reason}</p>}
 </article>)}</section>;
}

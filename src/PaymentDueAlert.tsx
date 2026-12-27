import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { AlarmClock, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { api } from "./api";
import { money, paymentMethodLabels, type User } from "./types";

type Feed = {today:string;checkedAt:string;dueCount:number;overdueCount:number;dueTotal:number;overdueTotal:number;items:{id:number;saleId:number;saleNumber:string;customerId:number;customerName:string;dueDate:string;currency:string;paymentType:string;remaining:number;tryAmount:number}[]};
const dateText=(value:string)=>value.split("-").reverse().join(".");
export function PaymentDueAlert({user}:{user:User}) {
  const {search}=useLocation();
  return <PaymentDueAlertContent key={search} user={user}/>;
}
function PaymentDueAlertContent({user}:{user:User}) {
  const allowed=["SALES","RECEIPTS"].some(p=>user.permissions?.includes(p));
  const [feed,setFeed]=useState<Feed|null>(null);
  const [error,setError]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [retry,setRetry]=useState(0);
  const {pathname,search}=useLocation();
  useEffect(()=>{
    if(!allowed)return;
    let active=true;
    let pending:AbortController|null=null;
    const load=()=>{
      pending?.abort();const controller=new AbortController();pending=controller;
      return api<Feed>("/payment-alerts",{signal:controller.signal}).then(data=>{if(active&&!controller.signal.aborted){setFeed(data);setError(false);}}).catch(()=>{if(active&&!controller.signal.aborted)setError(true);});
    };
    void load();
    const tick=setInterval(()=>{if(document.visibilityState==="visible")void load();},30000);
    const visible=()=>{if(document.visibilityState==="visible")void load();};
    window.addEventListener("focus",visible);
    document.addEventListener("visibilitychange",visible);
    return ()=>{active=false;pending?.abort();clearInterval(tick);window.removeEventListener("focus",visible);document.removeEventListener("visibilitychange",visible);};
  },[allowed,pathname,search,retry]);
  useEffect(()=>{
    if(!allowed)return;
    const original=document.title;
    if(error)document.title="⚠ Tahsilat kontrolü yapılamıyor | ÇELMAK";
    else if(feed?.items.length)document.title=`⚠ ${feed.items.length} ödeme bekliyor | ÇELMAK`;
    return ()=>{document.title=original;};
  },[allowed,feed?.items.length,error]);
  if(!allowed || (!error && !feed?.items.length))return null;
  return <section className={`payment-due-alert ${error?"is-stale":""}`} aria-label="Önemli tahsilat uyarısı">
    <div className="payment-due-head">
      <span className="payment-alarm-icon"><AlarmClock aria-hidden="true"/></span>
      <div className="payment-due-title" role="alert" aria-live="polite" aria-atomic="true">
        <b>{error?"TAHSİLAT UYARILARI GÜNCELLENEMEDİ":"TAHSİLAT ALARMI — ÖDEME TAKİBİ GEREKİYOR"}</b>
        {feed&&<p><strong>Bugün {feed.dueCount} ödeme · {money(feed.dueTotal)}</strong><span>Geciken {feed.overdueCount} ödeme · {money(feed.overdueTotal)}</span></p>}
        <small>{error?"Güncel vadeler kontrol edilemiyor. Son veriler güncel olmayabilir; bağlantıyı kontrol edin.":"Vade gelmesi tahsilat yapıldığı anlamına gelmez. Ödemeyi kontrol edin ve tahsilatı kaydedin."}</small>
      </div>
      <div className="payment-due-actions">
        {error&&<button type="button" onClick={()=>setRetry(v=>v+1)}><RefreshCw size={16}/>Yeniden dene</button>}
        {!!feed?.items.length&&<button type="button" aria-expanded={expanded} aria-controls="due-payment-records" onClick={()=>setExpanded(v=>!v)}>{expanded?"Listeyi küçült":"Tüm ödemeleri göster"}{expanded?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button>}
      </div>
    </div>
    {!!feed?.items.length&&<div className="payment-due-records" id="due-payment-records">
      {(expanded?feed.items:feed.items.slice(0,3)).map(item=><div className="payment-due-record" key={item.id}>
        <span className={`due-date-tag ${item.dueDate<feed.today?"late":""}`}>{item.dueDate===feed.today?"BUGÜN":`${Math.round((Date.parse(feed.today)-Date.parse(item.dueDate))/86400000)} GÜN GECİKTİ`}<small>{dateText(item.dueDate)}</small></span>
        <span className="due-customer"><b>{item.customerName}</b><small>{item.saleNumber} · {paymentMethodLabels[item.paymentType]||item.paymentType}</small></span>
        <strong>{money(item.remaining,item.currency)}{item.currency!=="TRY"&&<small>{money(item.tryAmount)}</small>}</strong>
        <NavLink to={user.permissions?.includes("RECEIPTS")?`/tahsilatlar?customerId=${item.customerId}&scheduleId=${item.id}`:`/satislar/${item.saleId}`}>{user.permissions?.includes("RECEIPTS")?"Tahsilatı kontrol et →":"Siparişi incele →"}</NavLink>
      </div>)}
      {!expanded&&feed.items.length>3&&<button type="button" className="due-more" onClick={()=>setExpanded(true)}>+{feed.items.length-3} ödeme daha var — tümünü göster</button>}
    </div>}
  </section>;
}

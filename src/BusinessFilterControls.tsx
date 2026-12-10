import {Fragment,useEffect,type ReactNode} from 'react';
import {NavLink,useLocation,useSearchParams,type NavLinkProps} from 'react-router-dom';
import {businessPage,businessQuery,businessLink,marketLabels,orderKindLabels} from './businessFilters';

export function BusinessNavLink(props:NavLinkProps){
 const location=useLocation();
 const query=new URLSearchParams(location.search);
 if(['/avanslar','/tahsilatlar','/raporlar/evraksiz','/raporlar/supheli'].includes(location.pathname))query.delete('orderKind');
 return <NavLink {...props} to={typeof props.to==='string'?businessLink(props.to,query.toString()):props.to}/>;
}
export function BusinessFilterFrame({children,responsibilityScope}:{children:ReactNode;responsibilityScope?:string}){
 const location=useLocation(),[params,setParams]=useSearchParams();
 useEffect(()=>{if(!businessPage(location.pathname))return;const next=new URLSearchParams(params);if(responsibilityScope==='FOREIGN')next.set('market','FOREIGN');if(responsibilityScope==='SPARE_PART')next.set('orderKind','SPARE_PART');if(next.toString()!==params.toString())setParams(next,{replace:true});},[location.pathname,params,responsibilityScope,setParams]);
 const supported=businessPage(location.pathname)&&location.pathname!=='/musteriler';
 const geoOnly=['/avanslar','/tahsilatlar','/raporlar/evraksiz','/raporlar/supheli'].includes(location.pathname);
 const query=businessQuery(location.search),market=responsibilityScope==='FOREIGN'?'FOREIGN':query.get('market')||'ALL';
 const kind=responsibilityScope==='SPARE_PART'||location.pathname==='/yedek-parcalar'?'SPARE_PART':query.get('orderKind')||'ALL';
 const change=(key:string,value:string)=>{const p=new URLSearchParams(params);if(value==='ALL')p.delete(key);else p.set(key,value);for(const k of ['page','sayfa','customerId','productId','productGroup','saleId','kayit','scheduleId','bolge'])p.delete(k);setParams(p);};
 return <>
  {supported&&<section className="panel business-filters no-print" aria-label="Bölge ve sipariş türü filtreleri">
   <label className="field"><span>Cari bölgesi</span><select disabled={responsibilityScope==='FOREIGN'} value={market} onChange={e=>change('market',e.target.value)}>{Object.entries(marketLabels).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
   {!geoOnly&&<label className="field"><span>Sipariş türü</span><select value={kind} disabled={responsibilityScope==='SPARE_PART'||location.pathname==='/yedek-parcalar'} onChange={e=>change('orderKind',e.target.value)}>{Object.entries(orderKindLabels).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>}
   <small>{marketLabels[market]} · {geoOnly?'Genel cari hesabı; tüm ürün türleri':orderKindLabels[kind]}{location.pathname==='/yedek-parcalar'?' · Parça kataloğu ortaktır; bölge filtresi siparişlere uygulanır.':''}</small>
  </section>}
  <Fragment key={businessQuery(location.search).toString()}>{children}</Fragment>
 </>;
}

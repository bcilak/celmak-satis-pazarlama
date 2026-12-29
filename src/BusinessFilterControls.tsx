import type {MarketAccess} from './marketAccess';
import {companies} from './companies';
import {Fragment,useEffect,type ReactNode} from 'react';
import {NavLink,useLocation,useSearchParams,type NavLinkProps} from 'react-router-dom';
import {businessPage,businessQuery,businessLink,marketLabels,orderKindLabels,leadSourceLabels,changeBusinessFilter} from './businessFilters';

export function BusinessNavLink(props:NavLinkProps){
 const location=useLocation();
 const query=new URLSearchParams(location.search);
 if(typeof props.to==='string'&&/^\/urunler(?:\/|\?|$)/.test(props.to)&&/^\/(?:teklifler|ihracat-dosyalari|ihracat-belgeleri)(?:\/|$)/.test(location.pathname))query.set('market','FOREIGN');
 if(['/avanslar','/tahsilatlar','/raporlar/evraksiz','/raporlar/supheli'].includes(location.pathname))query.delete('orderKind');
 return <NavLink {...props} to={typeof props.to==='string'?businessLink(props.to,query.toString()):props.to}/>;
}
export function CustomerMarketFilter({responsibilityScope,marketAccess}:{responsibilityScope?:string;marketAccess?:MarketAccess}){
 const location=useLocation(),[,setParams]=useSearchParams();
 if(!businessPage(location.pathname))return null;
 const domesticOnly=marketAccess==='DOMESTIC';
 const foreignOnly=marketAccess==='FOREIGN'||responsibilityScope==='FOREIGN'||(location.pathname==='/raporlar/yurtdisi-odemeler'||location.pathname.startsWith('/teklifler'));
 const market=domesticOnly?'DOMESTIC':foreignOnly?'FOREIGN':businessQuery(location.search).get('market')||'ALL';
 return <label className="field customer-market-filter"><span>Cari kapsamı</span><select aria-label="Cari kapsamı" disabled={foreignOnly||domesticOnly} value={market} onChange={e=>setParams(changeBusinessFilter(location.search,'market',e.target.value))}>
 {Object.entries(marketLabels).filter(([value])=>domesticOnly?value==='DOMESTIC':!foreignOnly||value==='FOREIGN').map(([value,label])=><option key={value} value={value}>{label}</option>)}
 </select></label>;
}
export function BusinessFilterFrame({children,responsibilityScope,marketAccess}:{children:ReactNode;responsibilityScope?:string;marketAccess?:MarketAccess}){
 const location=useLocation(),[params,setParams]=useSearchParams();
 useEffect(()=>{if(!businessPage(location.pathname))return;const next=new URLSearchParams(params);if(marketAccess==='DOMESTIC'){next.set('market','DOMESTIC');next.set('company','CELMAK');}else if(marketAccess==='FOREIGN'||responsibilityScope==='FOREIGN')next.set('market','FOREIGN');if(responsibilityScope==='SPARE_PART')next.set('orderKind','SPARE_PART');else if(location.pathname==='/raporlar/bayi-model')next.set('orderKind','MACHINE');if(location.pathname==='/raporlar/yurtdisi-odemeler'||location.pathname==='/teklifler')next.set('market','FOREIGN');if(location.pathname==='/raporlar/agro')next.set('leadSource','AGRO');if(next.toString()!==params.toString())setParams(next,{replace:true});},[location.pathname,params,responsibilityScope,marketAccess,setParams]);
 const supported=businessPage(location.pathname)&&location.pathname!=='/raporlar/supheli';
 const geoOnly=['/avanslar','/tahsilatlar','/raporlar/evraksiz','/raporlar/supheli'].includes(location.pathname);
 const query=businessQuery(location.search),market=marketAccess==='DOMESTIC'?'DOMESTIC':marketAccess==='FOREIGN'||responsibilityScope==='FOREIGN'?'FOREIGN':query.get('market')||'ALL';
 const machineReport=location.pathname==='/raporlar/bayi-model';
 const kind=responsibilityScope==='SPARE_PART'||location.pathname==='/yedek-parcalar'?'SPARE_PART':machineReport?'MACHINE':query.get('orderKind')||'ALL';
 const change=(key:'market'|'orderKind'|'leadSource',value:string)=>setParams(changeBusinessFilter(location.search,key,value));
 return <>
  {businessPage(location.pathname)&&<p className="info-note">Finansal kapsam: {companies[(params.get("company")||"CELMAK") as keyof typeof companies]?.name||"ÇELMAK"}. Borç, tahsilat ve avanslar bu şirket hesabına aittir.</p>}
  {supported&&<section className="panel business-filters no-print" aria-label="Bölge ve sipariş türü filtreleri">
   {!geoOnly&&location.pathname!=='/musteriler'&&<label className="field"><span>Sipariş türü</span><select value={kind} disabled={responsibilityScope==='SPARE_PART'||location.pathname==='/yedek-parcalar'||machineReport} onChange={e=>change('orderKind',e.target.value)}>{Object.entries(orderKindLabels).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>}
   <label className="field"><span>Cari edinme kaynağı</span><select aria-label="Cari edinme kaynağı" disabled={location.pathname==='/raporlar/agro'} value={location.pathname==='/raporlar/agro'?'AGRO':params.get('leadSource')||'ALL'} onChange={e=>change('leadSource',e.target.value)}>{Object.entries(leadSourceLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <small>{marketLabels[market]} · {geoOnly?'Genel cari hesabı; tüm ürün türleri':orderKindLabels[kind]}{location.pathname==='/yedek-parcalar'?' · Parça kataloğu ortaktır; bölge filtresi siparişlere uygulanır.':''}</small>
  </section>}
  <Fragment key={businessQuery(location.search).toString()}>{children}</Fragment>
 </>;
}

export function CompanySelector({marketAccess}:{marketAccess?:MarketAccess}){
 const location=useLocation(),[params,setParams]=useSearchParams();
 const company=params.get('company')||'CELMAK';
 if(/\/(yeni|duzenle|revizyon)$/.test(location.pathname))return null;
 return <label className="field customer-market-filter no-print"><span>İşlem yapılan şirket</span><select aria-label="İşlem yapılan şirket" value={marketAccess==='DOMESTIC'?'CELMAK':company} disabled={marketAccess==='DOMESTIC'} onChange={e=>{const next=changeBusinessFilter(location.search,'company',e.target.value);setParams(next);}}>{Object.entries(companies).map(([key,value])=><option key={key} value={key}>{value.name}</option>)}</select></label>;
}

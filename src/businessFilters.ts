export const leadSourceLabels:Record<string,string>={ALL:'Tüm kaynaklar',AGRO:'Agro üzerinden edinilenler',OTHER:'Agro işaretli olmayanlar'};
export const markets=['ALL','DOMESTIC','FOREIGN'] as const;
export const orderKinds=['ALL','MACHINE','SPARE_PART'] as const;
export const marketLabels:Record<string,string>={ALL:'Tüm cariler',DOMESTIC:'Yurt içi carileri',FOREIGN:'Yurt dışı carileri'};
export const orderKindLabels:Record<string,string>={ALL:'Tüm sipariş türleri',MACHINE:'Ana mamul',SPARE_PART:'Yedek parça'};
export function businessPage(path:string){return ['/', '/is-merkezi','/musteriler','/satislar','/teklifler','/yedek-parcalar','/sevkiyatlar','/onaylar','/kiymetli-evrak','/tahsilatlar','/avanslar','/e-belgeler','/cari-hareketler'].includes(path)||path.startsWith('/raporlar');}
export function businessQuery(search:string){
 const p=new URLSearchParams(search),q=new URLSearchParams();
 const company=p.get('company');if(company==='CELMAK'||company==='CELPA')q.set('company',company);
 const market=p.get('market')||p.get('bolge')||'ALL',kind=p.get('orderKind')||'ALL';
 if(markets.includes(market as typeof markets[number])&&market!=='ALL')q.set('market',market);
 if(orderKinds.includes(kind as typeof orderKinds[number])&&kind!=='ALL')q.set('orderKind',kind);
 const source=p.get("leadSource");if(source&&["AGRO","OTHER"].includes(source))q.set("leadSource",source);
 return q;
}
export function businessApiPath(path:string,search:string){
 const u=new URL(path,'http://local');
 if(!(/^\/(dashboard|customers|sales|shipments|shipment-plans|approvals|instruments|e-documents|account-activity|workspace|search|payment-alerts)$/.test(u.pathname)||u.pathname.startsWith('/reports/')))return u.pathname+u.search+u.hash;
 for(const [k,v] of businessQuery(search))if(!u.searchParams.has(k))u.searchParams.set(k,v);
 if(["/reports/unbacked","/reports/doubtful","/payment-alerts"].includes(u.pathname))u.searchParams.delete("orderKind");
 if(u.pathname==="/reports/doubtful")u.searchParams.delete("leadSource");
 return u.pathname+u.search;
}
export function businessLink(path:string,search:string){
 if(!path.startsWith('/'))return path;
 const u=new URL(path,'http://local');const company=businessQuery(search).get('company');if(company&&!u.searchParams.has('company'))u.searchParams.set('company',company);if(/^\/urunler(?:\/|$)/.test(u.pathname)){const market=businessQuery(search).get('market');if(market&&!u.searchParams.has('market'))u.searchParams.set('market',market);}if(!businessPage(u.pathname)&&u.pathname!=="/sevkiyatlar/yeni")return u.pathname+u.search+u.hash;
 for(const [k,v] of businessQuery(search))if(!u.searchParams.has(k))u.searchParams.set(k,v);
 if(u.pathname==='/yedek-parcalar')u.searchParams.set('orderKind','SPARE_PART');
 return u.pathname+u.search+u.hash;
}

export function changeBusinessFilter(search:string,key:'market'|'orderKind'|'leadSource'|'company',value:string){
 const next=new URLSearchParams(search);
 if(value==='ALL')next.delete(key);else next.set(key,value);
 for(const field of ['page','sayfa','customerId','productId','productGroup','productSubgroup','saleId','kayit','scheduleId','receiptId','shipmentId','bolge'])next.delete(field);
 return next;
}

export function clearBusinessFilters(search:string,extra:Record<string,string>={}){
 const next=new URLSearchParams(extra),company=businessQuery(search).get('company');
 if(company)next.set('company',company);
 return next;
}

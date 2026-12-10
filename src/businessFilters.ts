export const markets=['ALL','DOMESTIC','FOREIGN'] as const;
export const orderKinds=['ALL','MACHINE','SPARE_PART'] as const;
export const marketLabels:Record<string,string>={ALL:'Tüm bölgeler',DOMESTIC:'Yurt içi',FOREIGN:'Yurt dışı'};
export const orderKindLabels:Record<string,string>={ALL:'Tüm sipariş türleri',MACHINE:'Ana mamul',SPARE_PART:'Yedek parça'};
export function businessPage(path:string){return ['/', '/is-merkezi','/musteriler','/satislar','/yedek-parcalar','/sevkiyatlar','/onaylar','/kiymetli-evrak','/tahsilatlar','/avanslar','/e-belgeler','/cari-hareketler'].includes(path)||path.startsWith('/raporlar');}
export function businessQuery(search:string){
 const p=new URLSearchParams(search),q=new URLSearchParams();
 const market=p.get('market')||p.get('bolge')||'ALL',kind=p.get('orderKind')||'ALL';
 if(markets.includes(market as typeof markets[number])&&market!=='ALL')q.set('market',market);
 if(orderKinds.includes(kind as typeof orderKinds[number])&&kind!=='ALL')q.set('orderKind',kind);
 return q;
}
export function businessApiPath(path:string,search:string){
 const u=new URL(path,'http://local');
 if(!(/^\/(dashboard|customers|sales|shipments|shipment-plans|approvals|instruments|e-documents|account-activity|workspace|search)$/.test(u.pathname)||u.pathname.startsWith('/reports/')))return path;
 for(const [k,v] of businessQuery(search))if(!u.searchParams.has(k))u.searchParams.set(k,v);
 if(["/reports/unbacked","/reports/doubtful"].includes(u.pathname))u.searchParams.delete("orderKind");
 return u.pathname+u.search;
}
export function businessLink(path:string,search:string){
 if(!path.startsWith('/'))return path;
 const u=new URL(path,'http://local');if(!businessPage(u.pathname)&&u.pathname!=="/sevkiyatlar/yeni")return path;
 for(const [k,v] of businessQuery(search))if(!u.searchParams.has(k))u.searchParams.set(k,v);
 if(u.pathname==='/yedek-parcalar')u.searchParams.set('orderKind','SPARE_PART');
 return u.pathname+u.search+u.hash;
}

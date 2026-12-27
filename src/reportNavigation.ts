export function reportTabs(search:string,scope?:string,marketAccess?:string){
 const current=new URLSearchParams(search);
 const link=(path:string,values:Record<string,string>)=>{
  const next=new URLSearchParams();
  for(const key of ['market','from','to','includePending','leadSource','company']){const value=current.get(key);if(value)next.set(key,value);}
  for(const [key,value] of Object.entries(values))next.set(key,value);
  if(marketAccess==='DOMESTIC')next.set('market','DOMESTIC');else if(marketAccess==='FOREIGN'||scope==='FOREIGN')next.set('market','FOREIGN');
  if(scope==='SPARE_PART')next.set('orderKind','SPARE_PART');
  return path+(next.size?'?'+next:'');
 };
 return [
  {key:'foreignPayments',label:'Yurt dışı ödeme takibi',to:link('/raporlar/yurtdisi-odemeler',{market:'FOREIGN',orderKind:scope==='SPARE_PART'?'SPARE_PART':current.get('orderKind')||'ALL'})},
  {key:'agro',label:'Agro katkısı',to:link('/raporlar/agro',{leadSource:'AGRO',orderKind:scope==='SPARE_PART'?'SPARE_PART':current.get('orderKind')||'ALL'})},
  {key:'products',label:'Ürün / sipariş raporu',to:link('/raporlar',{orderKind:scope==='SPARE_PART'?'SPARE_PART':'ALL'})},
  ...(scope==='SPARE_PART'?[]:[{key:'machine',label:'Bayi / model raporu',to:link('/raporlar/bayi-model',{orderKind:'MACHINE'})}]),
  {key:'parts',label:'Yedek parça raporu',to:link('/raporlar',{orderKind:'SPARE_PART'})},
  {key:'foreign',label:'Yurt dışı raporu',to:link('/raporlar',{market:'FOREIGN',orderKind:scope==='SPARE_PART'?'SPARE_PART':current.get('orderKind')||'ALL'})},
  {key:'unbacked',label:'Evraksız alacaklar',to:link('/raporlar/evraksiz',{})},
  ...(scope==='SPARE_PART'?[]:[{key:'doubtful',label:'Şüpheli alacaklar',to:link('/raporlar/supheli',{})}]),
 ].filter(tab=>marketAccess!=='DOMESTIC'||!['foreignPayments','foreign'].includes(tab.key));
}

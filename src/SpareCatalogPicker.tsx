import {useEffect,useMemo,useState} from 'react';
import {api} from './api';
import {matchesWords} from './search';
import {money,type Product} from './types';

type Entry={id:number;productId:number;code:string;name:string;unit:string;model:string;section:string;position:string;assemblyQuantity:number|null;dealerPrice:number|null;retailPrice:number|null;source:string;page:number;warning:string|null;sourceName?:string};
type PriceReference={dealer:number|null;retail:number|null;source:string;page:number;warning?:string|null};
function ReferencePrices({references}:{references:PriceReference[]}){
 const groups=new Map<string,{dealer:number|null;retail:number|null;sources:Map<string,Set<number>>;warnings:Set<string>}>();
 for(const r of references){
  const key=JSON.stringify([r.dealer,r.retail]);
  let group=groups.get(key);
  if(!group){group={dealer:r.dealer,retail:r.retail,sources:new Map(),warnings:new Set()};groups.set(key,group);}
  const pages=group.sources.get(r.source)||new Set<number>();pages.add(r.page);group.sources.set(r.source,pages);
  if(r.warning)group.warnings.add(r.warning);
 }
 return <>{groups.size>1&&<small className="catalog-warning">Kataloglarda farklı referans fiyatları var.</small>}{Array.from(groups,([key,g])=><small key={key}>Bayi: {g.dealer===null?'Belirtilmedi':money(g.dealer)} · Perakende: {g.retail===null?'Belirtilmedi':money(g.retail)}<br/>{Array.from(g.sources,([source,pages])=>`${source} · PDF s.${Array.from(pages).sort((a,b)=>a-b).join(', ')}`).join(' / ')}{g.warnings.size>0&&<><br/>{Array.from(g.warnings).join(' · ')}</>}</small>)}</>;
}
export function PartReferencePrices({product}:{product:Product}){
 let refs:PriceReference[]=[];
 try{refs=JSON.parse(product.catalogReferences||'[]');}catch{/* Older product records have no references. */}
 return <div className="part-reference-prices"><ReferencePrices references={refs}/><small>Satış fiyatı siparişte elle girilir.</small></div>;
}
export function PartsCatalogImport({onImported}:{onImported:()=>void}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function run(){setBusy(true);try{const r=await api<{message:string;skipped:{code:string;reason:string}[]}>('/products/parts-catalog/import',{method:'POST'});setMessage(r.message+(r.skipped.length?' '+Array.from(new Set(r.skipped.map(x=>x.code))).join(', '):''));onImported();}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 return <section className="panel pad"><details><summary>PDF yedek parça kataloglarını aktar</summary><p>Gerçek parça kodları, makine/aksam bağlantıları ve bilgi amaçlı bayi/perakende fiyatları eklenir. Katalog adedi stok değildir; mevcut stok ve sipariş fiyatları korunur. Tekrar aktarım mükerrer kayıt oluşturmaz.</p><button type="button" className="mini-btn" disabled={busy} onClick={run}>{busy?'Aktarılıyor…':'Katalogları ekle / eşleştir'}</button>{message&&<p role="status">{message}</p>}</details></section>;
}

export function SpareCatalogPicker({products,onAdd}:{products:Product[];onAdd:(id:number)=>void}){
 const [entries,setEntries]=useState<Entry[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const [model,setModel]=useState(''),[section,setSection]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(1);
 useEffect(()=>{let cancelled=false;api<{entries:Entry[]}>('/products/parts-catalog').then(r=>{if(!cancelled)setEntries(r.entries);}).catch(e=>{if(!cancelled)setError(e.message);}).finally(()=>{if(!cancelled)setLoading(false);});return()=>{cancelled=true;};},[]);
 const models=Array.from(new Set(entries.map(e=>e.model)));
 const sections=Array.from(new Set(entries.filter(e=>!model||e.model===model).map(e=>e.section)));
 const filtered=useMemo(()=>entries.filter(e=>(!model||e.model===model)&&(!section||e.section===section)&&matchesWords(`${e.code} ${e.name} ${e.sourceName||""} ${e.model} ${e.section}`,search)),[entries,model,section,search]);
 const grouped=Array.from(new Map(filtered.map(e=>[e.productId,e])).values());
 const catalogIds=new Set(entries.map(e=>e.productId));
 const localParts=products.filter(p=>p.partCategory!=='MACHINE'&&!p.isCustom&&!catalogIds.has(p.id)&&!model&&!section&&matchesWords(`${p.code} ${p.name}`,search));
 const choices=[...grouped.map(e=>({id:e.productId,name:e.name,code:e.code,unit:e.unit,entry:e})),...localParts.map(p=>({id:p.id,name:p.name,code:p.code,unit:p.unit,entry:null}))];
 const lastPage=Math.max(1,Math.ceil(choices.length/8)),current=Math.min(page,lastPage);
 return <div className="spare-catalog">
  <p className="info-note">Makine seçerek parçaları daraltın veya tüm parçalarda kod/ad ile arayın. Farklı makinelerin parçaları aynı siparişe eklenebilir. Satış birim fiyatını aşağıda KDV dahil siz girersiniz.</p>
  <div className="form-grid">
   <label className="field"><span>Makine / model</span><select value={model} onChange={e=>{setModel(e.target.value);setSection('');setPage(1);}}><option value="">Tüm makineler / doğrudan parça ara</option>{models.map(m=><option key={m}>{m}</option>)}</select></label>
   <label className="field"><span>Aksam / bölüm</span><select value={section} onChange={e=>{setSection(e.target.value);setPage(1);}}><option value="">Tüm aksamlar</option>{sections.map(m=><option key={m}>{m}</option>)}</select></label>
   <label className="field wide"><span>Parça kodu veya adı</span><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Örn. 3TB-M0201-001-50 veya ön kutu"/></label>
  </div>
  {loading&&<p role="status">Parça kataloğu yükleniyor…</p>}{error&&<p role="alert" className="error-box">{error}</p>}
  <div className="product-picker">{choices.slice((current-1)*8,current*8).map(p=>{
   const refs=filtered.filter(e=>e.productId===p.id);
   const sourceNames=Array.from(new Set(refs.map(e=>e.sourceName).filter(n=>n&&n!==p.name)));
   return <button type="button" key={p.id} onClick={()=>onAdd(p.id)}><span><b>{p.name}</b><small>{p.code} · {p.unit}</small>{p.entry&&<small>{p.entry.model} · {p.entry.section}</small>}
    {sourceNames.length>0&&<small>Katalog adları: {sourceNames.join(' · ')}</small>}
    <ReferencePrices references={refs.map(e=>({dealer:e.dealerPrice,retail:e.retailPrice,source:e.source,page:e.page,warning:e.warning}))}/>
    {!p.entry&&<small>Yerel parça kaydı</small>}</span><strong>Ekle<small>Satış fiyatını elle gir</small></strong></button>;
  })}</div>
  {!loading&&!error&&!choices.length&&<p>Uygun parça bulunamadı. Makine/aksam seçimini temizleyin veya katalog aktarımını kontrol edin.</p>}
  <div className="head-actions"><span>{choices.length} parça · {current} / {lastPage}</span><button type="button" className="mini-btn" disabled={current<=1} onClick={()=>setPage(current-1)}>Önceki parçalar</button><button type="button" className="mini-btn" disabled={current>=lastPage} onClick={()=>setPage(current+1)}>Sonraki parçalar</button></div>
  <small>Katalog fiyatları TL referansıdır; KDV durumu belgede açıklanmamış olabilir. Satış tutarına otomatik uygulanmaz.</small>
 </div>;
}

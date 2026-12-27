import {useState} from 'react';
import type {Product} from './types';
import {RecordLink} from './RecordLink';
import {trailerProfiles,readTrailer,snapshotTrailer,type TrailerInput,type TrailerProfile} from './trailerConfigurations';
export function TrailerDetails({raw,expanded=false}:{raw?:string|null;expanded?:boolean}){const s=readTrailer(raw);return s?<details open={expanded||undefined} className="trailer-details"><summary>{s.family} · {s.selected.length} opsiyon{s.notes?' · özel istek':''}</summary><p>{s.specs.join(' · ')}</p><b>Standart donanım / Standard equipment</b><p>{s.standards.join(' · ')}</p><b>Seçilen opsiyonlar / Selected options</b><p>{s.selected.join(' · ')||'Standart donanım'}</p>{s.notes&&<p>{s.notes}</p>}</details>:null}
const optionGroups=[
 {title:'Fren ve lastikler',ids:['airBrake','tyre0','tyre1']},
 {title:'Damper ve kasa',ids:['threeWay','third','open2','open3','grain']},
 {title:'Donanım ve koruma',ids:['plasticGuard','plasticBox','hydraulicJack','ladder','water','platform','bumper','lightGuard']},
 {title:'Branda ve boşaltma',ids:['tent','tentMechanism','auger']},
 {title:'Yedek lastik',ids:['spare','spareHolder']},
 {title:'İkinci römork bağlantıları',ids:['hitch','tow','electric','airHitch','brakeHitch']},
];
const localOption=(label:string)=>label.startsWith('Lastik /')?'Lastik: '+label.split(':').slice(1).join(':').trim():label.split(' / ')[0];
const localSpec=(label:string)=>label.includes(':')?label.split(' / ')[0]+': '+label.split(':').slice(1).join(':').trim():label.split(' / ')[0];
export function TrailerOptions({profile,value,onChange,disabled=false}:{profile:TrailerProfile;value:TrailerInput;onChange:(v:TrailerInput)=>void;disabled?:boolean}){
 const [query,setQuery]=useState('');
 const preview=readTrailer(snapshotTrailer(value,profile.model,true))!;
 const toggle=(id:string,checked:boolean)=>{const o=profile.options.find(o=>o.id===id)!;onChange({...value,options:checked?[...value.options.filter(id=>!o.group||profile.options.find(x=>x.id===id)?.group!==o.group),id]:value.options.filter(x=>x!==id)})};
 return <div className="trailer-options">
  <div className="trailer-spec-grid">{preview.specs.slice(0,4).map(s=><div key={s}><small>{localSpec(s).split(':')[0]}</small><b>{localSpec(s).split(':').slice(1).join(':')}</b></div>)}</div>
  <details className="trailer-reference"><summary>Teknik ölçüler ve standart donanım</summary><p>{preview.specs.slice(4).map(localSpec).join(' · ')}</p><ul>{preview.standards.map(s=><li key={s}>{localOption(s)}</li>)}</ul><small>Ölçüler standart yurt dışı modelinin referansıdır. Ek donanım sonrası ölçüler üretimle teyit edilir.</small></details>
  <div className="trailer-selection-bar"><b>{value.options.length?`${value.options.length} opsiyon seçildi`:'Standart donanım seçili'}</b>{value.options.length>0&&!disabled&&<button type="button" className="text-btn" onClick={()=>onChange({...value,options:[]})}>Opsiyonları temizle</button>}</div>
  {value.options.length>0&&<div className="trailer-selected-chips">{profile.options.filter(o=>value.options.includes(o.id)).map(o=><span key={o.id}>{localOption(o.label)}{!disabled&&<button type="button" aria-label={`${localOption(o.label)} seçimini kaldır`} onClick={()=>toggle(o.id,false)}>×</button>}</span>)}</div>}
  <label className="field trailer-option-search"><span>Opsiyon ara</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Lastik, fren, branda…"/></label>
  <div className="trailer-option-groups">{optionGroups.map((g,i)=>{const options=profile.options.filter(o=>g.ids.includes(o.id)&&localOption(o.label).toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));return options.length?<details key={g.title} open={query?true:undefined} className="trailer-option-group"><summary>{g.title}<small>{options.filter(o=>value.options.includes(o.id)).length} seçili · {options.length} seçenek</small></summary><div className="trailer-option-grid">{options.map(o=><label key={o.id} className={value.options.includes(o.id)?'selected':''}><input type="checkbox" disabled={disabled} checked={value.options.includes(o.id)} onChange={e=>toggle(o.id,e.target.checked)}/><span>{localOption(o.label)}</span></label>)}</div>{i===5&&<small>Katalogdaki bağlantı tanımları korunmuştur; uygun bağlantı tipini üretimle teyit edin.</small>}</details>:null})}</div>
  {query&&!profile.options.some(o=>localOption(o.label).toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')))&&<p className="info-note">Bu aramayla eşleşen opsiyon yok.</p>}
  <label className="field"><span>Diğer donanım isteği</span><textarea disabled={disabled} maxLength={500} value={value.notes} placeholder="Listede bulunmayan isteği yazın. Model adı değişmez." onChange={e=>onChange({...value,notes:e.target.value})}/></label>
 </div>
}

export function TrailerConfigurator({products,onAdd}:{products:Product[];onAdd:(product:Product,input:TrailerInput)=>void}){
 const [added,setAdded]=useState(false);const [open,setOpen]=useState(false);const [id,setId]=useState(trailerProfiles[0].id);const [value,setValue]=useState<TrailerInput>({profileId:id,options:[],notes:''});const profile=trailerProfiles.find(p=>p.id===id)!;const product=products.find(p=>p.manufacturerModel===profile.model);
 return <section className="trailer-configurator"><button type="button" className="mini-btn" aria-expanded={open} onClick={()=>setOpen(!open)}>Opsiyonlu Römorklar · Yurt dışı {open?'−':'+'}</button>{open&&<><p>Modeli ve donanımları seçin. Raporlamada ana model korunur. Opsiyonlar dahil satış fiyatını sipariş satırında elle girin.</p><label className="field"><span>Römork modeli</span><select value={id} onChange={e=>{setAdded(false);setId(e.target.value);setValue({profileId:e.target.value,options:[],notes:''})}}>{trailerProfiles.map(p=><option key={p.id} value={p.id}>{p.family} · {p.model} · {p.capacity} ton</option>)}</select></label>{product&&<RecordLink kind="product" id={product.id}>Ürün kartını aç · {profile.model}</RecordLink>}<p className="trailer-example-price">Örnek fiyat: {profile.exampleEur.toLocaleString('tr-TR')} EUR · Satış fiyatına aktarılmaz.</p><TrailerOptions key={profile.id} profile={profile} value={value} onChange={setValue}/><button type="button" className="primary-btn" disabled={!product} onClick={()=>{if(product){onAdd(product,value);setAdded(true)}}}>Bu donanımla siparişe ekle</button>{added&&<p role="status">Siparişe eklendi. Miktarı ve opsiyonlar dahil satış fiyatını girin. <a href="#siparis-kalemleri">Sipariş kalemlerini görüntüle</a></p>}{!product&&<p role="alert">Bu model ürün kataloğunda henüz etkin değil.</p>}</>}</section>
}

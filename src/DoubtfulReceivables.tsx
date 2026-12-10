import {BusinessNavLink as NavLink} from "./BusinessFilterControls";
import {useSearchParams} from "react-router-dom";
import { matchesWords } from "./search";
import { downloadCsv } from "./csv";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { FileWarning, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { api } from "./api";
import { MoneyInput } from "./OrderTools";
import { ReportTabs } from "./UnbackedReport";
import { money, type Customer, type User } from "./types";

type Row={market:string;id:number;customerName:string;amount:number;note:string;updatedAt:string};
type Feed={rows:Row[];total:number};
const empty={market:"UNSPECIFIED",customerName:"",amount:0,note:""};
export function DoubtfulReceivables({user}:{user:User}) {
  const [params,setParams]=useSearchParams();
  const focusId=Number(params.get("kayit"));
  const [feed,setFeed]=useState<Feed|null>(null);
  const [customers,setCustomers]=useState<Customer[]>([]);
  const [query,setQuery]=useState("");
  const [editing,setEditing]=useState<number|"new"|null>(null);
  const [form,setForm]=useState(empty);
  const [removing,setRemoving]=useState<Row|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const canEdit=["ADMIN","ACCOUNTING","SALES"].includes(user.role);
  const load=useCallback(async()=>{setFeed(await api<Feed>("/reports/doubtful"));},[]);
  useEffect(()=>{api<Feed>("/reports/doubtful").then(setFeed).catch(e=>setError(e.message));api<Customer[]>("/customers").then(setCustomers).catch(()=>{});},[load]);
  const save=async(e:FormEvent)=>{
    e.preventDefault();if(busy)return;
    setBusy(true);setError("");setMessage("");
    try {
      const result=await api<{message:string}>(editing==="new"?"/reports/doubtful":`/reports/doubtful/${editing}`,{method:editing==="new"?"POST":"PUT",body:JSON.stringify(form)});
      setEditing(null);setMessage(result.message);await load();
    }catch(e){setError(e instanceof Error?e.message:"Kaydedilemedi.");}finally{setBusy(false);}
  };
  const remove=async()=>{
    if(!removing||busy)return;setBusy(true);setError("");setMessage("");
    try{const result=await api<{message:string}>(`/reports/doubtful/${removing.id}`,{method:"DELETE"});if(editing===removing.id)setEditing(null);setRemoving(null);setMessage(result.message);await load();}
    catch(e){setError(e instanceof Error?e.message:"Silinemedi.");}finally{setBusy(false);}
  };
  const rows=(feed?.rows||[]).filter(x=>(!focusId||x.id===focusId)&&matchesWords(`${x.customerName} ${x.note}`,query));
  return <>
    <div className="page-head"><div><span className="eyebrow">BİLGİ AMAÇLI TAKİP</span><h1>Şüpheli alacaklar</h1><p>Şüpheli alacak olarak takip etmek istediğiniz cari adlarını ve tutarlarını yönetin.</p></div>{canEdit&&<button type="button" className="primary-btn" disabled={busy} onClick={()=>{setEditing("new");setForm(empty);setError("");setMessage("");}}><Plus/>Kayıt ekle</button>}</div>
    <ReportTabs/>
    <p className="info-note">Eski bilgi kayıtlarında bölge belirtilmemiş olabilir. Bunlar Tüm bölgeler görünümünde yer alır; düzenleyerek bölgesini seçebilirsiniz. Firma adından otomatik eşleştirme yapılmaz.</p>
    <section className="doubtful-notice"><FileWarning/><div><b>Yalnızca bilgi amaçlıdır</b><p>Bu listedeki kayıtlar cari bakiyesine, muhasebeye, tahsilatlara, siparişlere veya ödeme alarmlarına işlenmez. Buraya eklenen isim yeni bir cari hesabı oluşturmaz.</p></div></section>
    {error&&<div className="error-box" role="alert">{error}</div>}
    {message&&<p className="info-note" role="status">{message}</p>}
    <div className="metric-grid"><button type="button" className="metric drill-card" onClick={()=>{setQuery("");setParams(p=>{const q=new URLSearchParams(p);q.delete("kayit");return q;});document.getElementById("supheli-kayitlar")?.scrollIntoView({behavior:"smooth"});}}> <span className="metric-icon"><FileWarning/></span><div><small>Şüpheli alacak toplamı · TL</small><strong>{feed?money(feed.total):"—"}</strong><p>{feed?.rows.length||0} bilgi kaydı</p></div></button></div>
    {editing!==null&&<form className="panel doubtful-form" onSubmit={save}><h2>{editing==="new"?"Şüpheli alacak ekle":"Kaydı düzenle"}</h2><div className="form-grid">
      <label className="field"><span>Cari / firma adı</span><input required autoFocus list="doubtful-customer-names" maxLength={250} value={form.customerName} onChange={e=>setForm({...form,customerName:e.target.value})}/><small className="field-help">Mevcut bir cari adı seçebilir veya doğrudan firma adı yazabilirsiniz.</small></label>
      <label className="field"><span>Bölge (bilgi amaçlı)</span><select value={form.market} onChange={e=>setForm({...form,market:e.target.value})}><option value="UNSPECIFIED">Bölge belirtilmedi</option><option value="DOMESTIC">Yurt içi</option><option value="FOREIGN">Yurt dışı</option></select></label>
      <datalist id="doubtful-customer-names">{customers.map(c=><option key={c.id} value={c.name}>{c.code}</option>)}</datalist>
      <label className="field"><span>Tutar · TL</span><MoneyInput currency="TRY" required value={form.amount} onChange={amount=>setForm({...form,amount})}/></label>
      <label className="field wide"><span>Açıklama</span><textarea maxLength={1000} value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Örn. 2018 yılından kalan bakiye"/></label>
    </div><div className="head-actions"><button type="button" className="mini-btn" disabled={busy} onClick={()=>setEditing(null)}>Vazgeç</button><button className="primary-btn" disabled={busy||!form.customerName.trim()||form.amount<0}>{busy?"Kaydediliyor…":"Kaydet"}</button></div></form>}
    {removing&&<section className="panel doubtful-delete" role="alertdialog" aria-label="Şüpheli alacak kaydını sil"><b>{removing.customerName} — {money(removing.amount)}</b><p>Bu bilgi kaydı listeden çıkarılsın mı?</p><div className="head-actions"><button type="button" autoFocus className="mini-btn" disabled={busy} onClick={()=>setRemoving(null)}>Vazgeç</button><button type="button" className="primary-btn" disabled={busy} onClick={()=>void remove()}>Evet, listeden çıkar</button></div></section>}
    {focusId>0&&<p className="info-note">Seçilen bilgi kaydı gösteriliyor. <button type="button" className="text-btn" onClick={()=>setParams({})}>Tüm kayıtlara dön</button></p>}
    <section className="panel" id="supheli-kayitlar"><div className="toolbar"><label className="search-input"><Search/><input aria-label="Şüpheli alacak ara" placeholder="Cari adı veya açıklama ara…" value={query} onChange={e=>{setQuery(e.target.value);setParams({});}}/></label><span>{rows.length} kayıt</span><button type="button" className="mini-btn" disabled={!rows.length} onClick={()=>downloadCsv('celmak-supheli-alacaklar.csv',['Cari / firma','Açıklama','Tutar (TL)','Bölge'],rows.map(x=>[x.customerName,x.note,x.amount,x.market]))}>Excel için CSV indir</button></div>
      <div className="table-wrap"><table><thead><tr><th>Cari / firma</th><th>Açıklama</th><th className="num">Tutar · TL</th>{canEdit&&<th>İşlemler</th>}</tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><b><NavLink className="record-link" to={`?${new URLSearchParams({...Object.fromEntries(params),kayit:String(r.id)})}`}>{r.customerName}</NavLink></b></td><td>{r.note||"—"}</td><td className="num"><b>{money(r.amount)}</b></td>{canEdit&&<td><div className="head-actions"><button type="button" className="mini-btn" disabled={busy} onClick={()=>{setEditing(r.id);setForm({customerName:r.customerName,amount:r.amount,note:r.note,market:r.market||"UNSPECIFIED"});setError("");}}><Pencil size={14}/>Düzenle</button><button type="button" className="mini-btn danger-btn" disabled={busy} onClick={()=>setRemoving(r)}><Trash2 size={14}/>Çıkar</button></div></td>}</tr>)}</tbody><tfoot><tr><th colSpan={2}>{query?"Listelenen tutar":"TOPLAM"}</th><th className="num">{money(rows.reduce((t,r)=>t+r.amount,0))}</th>{canEdit&&<th/>}</tr></tfoot></table></div>
      {!feed&&!error&&<p className="info-note pad">Liste yükleniyor…</p>}{feed&&!rows.length&&<p className="info-note pad">{query?"Aramaya uygun kayıt yok.":"Henüz bilgi kaydı bulunmuyor."}</p>}
    </section>
  </>;
}

import {useRef,useState} from 'react';
import {api,ApiError} from './api';
import {RecordLink} from './RecordLink';
import {type Customer} from './types';

export function PersonBuyer({onSelect}:{onSelect:(customer:Customer)=>void}){
 const [name,setName]=useState(''),[phone,setPhone]=useState(''),[address,setAddress]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const [matches,setMatches]=useState<{id:number;name:string;phone?:string;active:number}[]>([]);
 async function selectExisting(id:number){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const {customer}=await api<{customer:Customer}>(`/customers/${id}`);if(customer.active===0)throw new Error('Bu cari pasif. Yeni sipariş için yöneticinizle görüşün.');onSelect(customer);}
  catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}
 }
 async function save(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setMatches([]);
  try{
   const {id}=await api<{id:number}>('/sales/person-buyer',{method:'POST',body:JSON.stringify({name,phone,address,isTest:sessionStorage.getItem('celmak-data-scope')==='TEST'})});
   const {customer}=await api<{customer:Customer}>(`/customers/${id}`);onSelect(customer);
  }catch(e){setError((e as Error).message);if(e instanceof ApiError&&e.status===409){const data=e.data as {matches?:unknown};if(Array.isArray(data?.matches))setMatches(data.matches.filter((row):row is {id:number;name:string;phone?:string;active:number}=>!!row&&typeof row==='object'&&typeof row.id==='number'&&typeof row.name==='string'&&typeof row.active==='number'));}}
  finally{lock.current=false;setBusy(false);}
 }
 return <div className="form-grid">
  <label className="field"><span>Alıcı ad soyad</span><input maxLength={180} value={name} onChange={e=>{setName(e.target.value);setMatches([]);}} autoComplete="name"/></label>
  <label className="field"><span>Telefon (isteğe bağlı)</span><input type="tel" maxLength={30} value={phone} onChange={e=>{setPhone(e.target.value);setMatches([]);setError('');}} autoComplete="tel"/></label>
  <label className="field wide"><span>Adres (isteğe bağlı)</span><input maxLength={300} value={address} onChange={e=>setAddress(e.target.value)} autoComplete="street-address"/></label>
  <p className="info-note">Şahıs için bir cari hesabı açılır. Sipariş, ödeme, kalan borç ve sevkiyat bu hesapta izlenir. Daha önce alışveriş yaptıysa kayıtlı alıcılar içinde arayın.</p>
  {error&&<p role="alert" className="error-box">{error}</p>}
  {!!matches.length&&<div className="panel"><b>Mevcut alıcılar</b><p>Yeni bir cari açmak yerine doğru kaydı seçin.</p>{matches.map(customer=><div className="head-actions" key={customer.id}><RecordLink kind="customer" id={customer.id}>{customer.name}</RecordLink><span>{customer.phone||'Telefon yok'}{customer.active===0?' · Pasif':''}</span><button type="button" className="mini-btn" disabled={busy||customer.active===0} onClick={()=>selectExisting(customer.id)}>Bu alıcıyı kullan</button></div>)}</div>}
  <button type="button" className="mini-btn" onClick={save} disabled={busy||name.trim().length<2}>{busy?'Kaydediliyor…':'Alıcıyı kaydet ve seç'}</button>
 </div>;
}

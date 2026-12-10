import {useState} from 'react';
import {api} from './api';
import {type Customer} from './types';

export function PersonBuyer({onSelect}:{onSelect:(customer:Customer)=>void}){
 const [name,setName]=useState(''),[phone,setPhone]=useState(''),[address,setAddress]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save(){
  if(busy)return;setBusy(true);setError('');
  try{
   const {id}=await api<{id:number}>('/sales/person-buyer',{method:'POST',body:JSON.stringify({name,phone,address,isTest:sessionStorage.getItem('celmak-data-scope')==='TEST'})});
   const {customer}=await api<{customer:Customer}>(`/customers/${id}`);onSelect(customer);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <div className="form-grid">
  <label className="field"><span>Alıcı ad soyad</span><input maxLength={180} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label>
  <label className="field"><span>Telefon (isteğe bağlı)</span><input type="tel" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel"/></label>
  <label className="field wide"><span>Adres (isteğe bağlı)</span><input maxLength={300} value={address} onChange={e=>setAddress(e.target.value)} autoComplete="street-address"/></label>
  <p className="info-note">Şahıs için bir cari hesabı açılır. Sipariş, ödeme, kalan borç ve sevkiyat bu hesapta izlenir. Daha önce alışveriş yaptıysa kayıtlı alıcılar içinde arayın.</p>
  {error&&<p role="alert" className="error-box">{error}</p>}
  <button type="button" className="mini-btn" onClick={save} disabled={busy||name.trim().length<2}>{busy?'Kaydediliyor…':'Alıcıyı kaydet ve seç'}</button>
 </div>;
}

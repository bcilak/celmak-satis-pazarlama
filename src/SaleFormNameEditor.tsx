import {useState,type FormEvent} from 'react';
import {api} from './api';
export function SaleFormNameEditor({sale,onSaved}:{sale:{id:number;formName?:string|null};onSaved:()=>void}){
 const [open,setOpen]=useState(false),[value,setValue]=useState(''),[expected,setExpected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function save(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');try{await api(`/sales/${sale.id}/document-details`,{method:'PATCH',body:JSON.stringify({formName:value,expected:{formName:expected}})});setOpen(false);onSaved();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 if(!open)return <button className="mini-btn" onClick={()=>{setValue(sale.formName||'');setExpected(sale.formName||'');setError('');setOpen(true);}}>Sipariş formundaki ismi düzenle</button>;
 return <form className="panel" onSubmit={save}><h3>Sipariş formundaki isim</h3><p>Bu isim, siparişi sisteme giren kullanıcının kimliğinden bağımsızdır. Kesinleşmiş ihracat belgeleri kendi kayıtlı sürümlerini korur.</p><label className="field"><span>Formda görünecek ad soyad</span><input required minLength={1} maxLength={100} disabled={busy} value={value} onChange={e=>setValue(e.target.value)}/></label>{error&&<p role="alert" className="error-box">{error}</p>}<div className="head-actions"><button type="button" className="mini-btn" disabled={busy} onClick={()=>setOpen(false)}>Vazgeç</button><button className="primary-btn" disabled={busy||value.trim()===expected}>İsmi kaydet</button></div></form>;
}

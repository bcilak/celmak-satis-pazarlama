import {useState,type FormEvent} from 'react';
import {api} from './api';

type Details={vehiclePlate?:string;driverName?:string;dispatchNumber?:string;recipientName?:string};
export function ShipmentDetailsEditor({shipment,onSaved}:{shipment:Details&{id:number;status:string};onSaved:()=>void}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const normalized=()=>({vehiclePlate:shipment.vehiclePlate||'',driverName:shipment.driverName||'',dispatchNumber:shipment.dispatchNumber||'',recipientName:shipment.recipientName||''});
 const [values,setValues]=useState(normalized),[expected,setExpected]=useState(()=>({...normalized(),status:shipment.status}));
 const save=async(event:FormEvent)=>{
  event.preventDefault();if(busy)return;setBusy(true);setError('');
  try{await api(`/shipments/${shipment.id}/details`,{method:'PATCH',body:JSON.stringify({...values,expected})});setOpen(false);onSaved();}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 if(!open)return <button type="button" className="mini-btn" onClick={()=>{setValues(normalized());setExpected({...normalized(),status:shipment.status});setError('');setOpen(true);}}>İrsaliye / teslim bilgilerini düzenle</button>;
 return <form className="panel" onSubmit={save}>
  <p>Sevkiyatın durumu, miktarları ve cari kayıtları değişmez.</p>
  <div className="form-grid">{([['dispatchNumber','İrsaliye numarası',60],['vehiclePlate','Araç plakası',20],['driverName','Şoför',120],['recipientName','Teslim alan kişi',120]] as const).map(([field,label,max])=><label className="field" key={field}><span>{label}</span><input value={values[field]} maxLength={max} required={field==='recipientName'&&shipment.status==='DELIVERED'} disabled={busy} onChange={event=>setValues({...values,[field]:event.target.value})}/></label>)}</div>
  {error&&<p className="error-box" role="alert">{error}</p>}
  <div className="head-actions"><button type="button" className="mini-btn" disabled={busy} onClick={()=>setOpen(false)}>Vazgeç</button><button className="primary-btn" disabled={busy}>{busy?'Kaydediliyor…':'Bilgileri kaydet'}</button></div>
 </form>;
}

import {useRef,useState} from 'react';
import {api} from './api';
export function CustomerAgroSource({customerId,isAgro,canEdit,onSaved}:{customerId:number;isAgro:boolean;canEdit:boolean;onSaved:(value:boolean)=>void}){
 const [checked,setChecked]=useState(isAgro),[busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 async function save(){if(lock.current||!canEdit)return;lock.current=true;setBusy(true);setError('');try{await api(`/customers/${customerId}/agro-source`,{method:'PUT',body:JSON.stringify({isAgro:checked,expectedIsAgro:isAgro})});onSaved(checked);}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 return <section className="panel pad"><h2>Cari edinme kaynağı</h2><label className="check-field"><input type="checkbox" checked={checked} disabled={!canEdit||busy} onChange={e=>setChecked(e.target.checked)}/>Bu cari Agro programı üzerinden edinildi</label><p className="muted-note">İşaret, geçmiş siparişleri de Agro filtrelerine dahil eder. Değişiklik tutarları veya bakiyeyi etkilemez; işlem geçmişine kaydedilir.</p>{error&&<p className="error-box" role="alert">{error}</p>}{canEdit&&checked!==isAgro&&<button type="button" className="primary-btn" disabled={busy} onClick={()=>void save()}>{busy?'Kaydediliyor…':'Kaynak bilgisini kaydet'}</button>}</section>;
}

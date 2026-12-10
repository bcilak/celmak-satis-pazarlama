import {useState} from 'react';
import {api} from './api';
import {useRemoteResource} from './useRemoteResource';
import {ListLoadStatus} from './ListLoadStatus';
export function SaleResponsibility({saleId,canTransfer,onSaved}:{saleId:number;canTransfer:boolean;onSaved:(text:string)=>void}){
 const {data,error,loading,reload}=useRemoteResource<{responsibleUserId:number;responsibleName:string;candidates:{id:number;name:string}[]}>(`/sales/${saleId}/responsibility`);
 const [target,setTarget]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function transfer(){if(!data||busy)return;setBusy(true);setMessage('');try{const result=await api<{message:string}>(`/sales/${saleId}/responsibility`,{method:'POST',body:JSON.stringify({userId:target,expectedUserId:data.responsibleUserId})});setTarget(0);reload();onSaved(result.message);}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 return <section className="panel"><h2>Sipariş sorumlusu</h2><ListLoadStatus loading={loading} error={error} onRetry={reload}/>{data&&<><p><b>{data.responsibleName}</b> · Ödeme ve sipariş değişikliklerini bu sorumlu yürütür. Cari bakiyesi ortak hesaptır.</p>{canTransfer&&<div className="head-actions"><label className="field"><span>Sorumluluğu aktar</span><select value={target} disabled={busy} onChange={e=>setTarget(Number(e.target.value))}><option value={0}>Yeni sorumlu seçin</option>{data.candidates.filter(x=>x.id!==data.responsibleUserId).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button type="button" className="mini-btn" disabled={busy||!target} onClick={transfer}>{busy?'Aktarılıyor…':'Sorumluyu değiştir'}</button></div>}</>}{message&&<p className="error-box" role="alert">{message}</p>}</section>;
}

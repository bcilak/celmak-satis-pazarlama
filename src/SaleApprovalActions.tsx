import {useRef,useState} from 'react';
import {api} from './api';
import {useRemoteResource} from './useRemoteResource';
import {ListLoadStatus} from './ListLoadStatus';
import {RevisionReview} from './RevisionReview';
import {money,type Approval,type User} from './types';

type Decision='APPROVED'|'REJECTED'|'REVISION_REQUESTED';

export function SaleApprovalActions({saleId,user,onDone}:{saleId:number;user:User;onDone:(message:string)=>void}){
 const permitted=user.role==='ADMIN'&&!!user.permissions?.includes('APPROVALS');
 // The server determines assignment and supervisory access.
 const {data,error,loading,reload}=useRemoteResource<Approval[]>(permitted?'/approvals?orderKind=ALL&market=ALL':null);
 const [reason,setReason]=useState<Record<number,string>>({});
 const [busy,setBusy]=useState(false),[failure,setFailure]=useState('');
 const lock=useRef(false);
 if(!permitted)return null;
 const pending=(data||[]).filter(a=>a.saleId===saleId&&a.status==='PENDING'&&a.canDecide);
 async function decide(approval:Approval,decision:Decision){
  if(lock.current)return;
  const note=(reason[approval.id]||'').trim();
  if(decision!=='APPROVED'&&note.length<3){setFailure('Ret veya düzeltme nedeni en az 3 karakter olmalıdır.');return;}
  lock.current=true;setBusy(true);setFailure('');
  try{
   await api(`/approvals/${approval.id}/decision`,{method:'POST',body:JSON.stringify({decision,reason:note||undefined})});
   reload();
   const message=decision==='APPROVED'?'Sipariş onaylandı.':decision==='REJECTED'?'Sipariş reddedildi.':'Düzeltme talebi gönderildi.';
   onDone(approval.revision&&decision==='APPROVED'?'Sipariş revizyonu onaylandı ve uygulandı.':message);
  }catch(e){setFailure((e as Error).message);reload();}
  finally{lock.current=false;setBusy(false);}
 }
 return <>
  <ListLoadStatus loading={loading} error={error} onRetry={reload}/>
  {failure&&<p className="error-box" role="alert">{failure}</p>}
  {pending.map(a=><section key={a.id} className="panel pad no-print sale-approval-decision" aria-label="Sipariş onay kararı">
   <h2>{a.revision?'Sipariş revizyonu için karar verin':'Sipariş için karar verin'}</h2>
   <p><b>{a.saleNumber}</b> · {a.customerName} · {money(a.revision?.newTotal??a.grandTotal,a.currency)}</p>
   {a.revision&&<><p className="info-note">Yukarıda mevcut sipariş gösterilir. Aşağıdaki revizyon, onayladığınızda uygulanır.</p><RevisionReview preview={a.revision}/></>}
   <label className="field"><span>Karar açıklaması</span><textarea rows={3} maxLength={500} disabled={busy} value={reason[a.id]||''} placeholder="Ret veya düzeltme için neden yazın. Onayda isteğe bağlıdır." onChange={e=>setReason(values=>({...values,[a.id]:e.target.value}))}/></label>
   <small>Reddetmek veya düzeltme istemek için en az 3 karakterlik açıklama girin.</small>
   <div className="head-actions">
    <button type="button" className="mini-btn reject-btn" disabled={busy||(reason[a.id]||'').trim().length<3} onClick={()=>void decide(a,'REJECTED')}>Reddet</button>
    <button type="button" className="mini-btn revise-btn" disabled={busy||(reason[a.id]||'').trim().length<3} onClick={()=>void decide(a,'REVISION_REQUESTED')}>Düzeltme iste</button>
    <button type="button" className="primary-btn approve-btn" disabled={busy} onClick={()=>void decide(a,'APPROVED')}>{busy?'Kaydediliyor…':'Onayla'}</button>
   </div>
  </section>)}
 </>;
}

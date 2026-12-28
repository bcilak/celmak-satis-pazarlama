import {useState} from 'react';
import {useLocation,useParams,useSearchParams} from 'react-router-dom';
import {businessToday} from './businessDate';
import {foreignTermsEnglish} from './foreignPayments';
import {money} from './types';
import {type QuoteDoc,type QuotePayload,quoteStatuses} from './quoteTypes';
import {QuoteEditor} from './QuoteEditor';
import './quotes.css';
import {QuoteList} from './QuoteList';
import {QuoteWorkflow} from './QuoteWorkflow';
import {productImageUrl} from './productImages';


import {BusinessNavLink as NavLink} from './BusinessFilterControls';
import {api} from './api';
import {useRemoteResource} from './useRemoteResource';
import {ListLoadStatus} from './ListLoadStatus';
import {RecordLink} from './RecordLink';
import {companies} from './companies';






import {useNavigationUser} from './navigationUser';


const date=(s:string)=>s.slice(0,10).split('-').reverse().join('.');
const total=(p:QuotePayload)=>p.items.reduce((s,r)=>s+(r.quantity||0)*r.unitPrice,0);
export function QuoteScreen(){
 const {id}=useParams(),location=useLocation(),user=useNavigationUser();
 if(/\/(yeni|revizyon)$/.test(location.pathname)&&user&&!["ADMIN","SALES"].includes(user.role))return <p className="info-note">Teklif hazırlama yetkiniz bulunmuyor.</p>;
 if(location.pathname.endsWith('/yeni'))return <div className="quote-workspace"><QuoteEditor/></div>;
 if(location.pathname.endsWith('/revizyon'))return <div className="quote-workspace"><QuoteEditor key={id} id={Number(id)}/></div>;
 return <div className="quote-workspace">{id?<QuoteDetail id={Number(id)} print={location.pathname.endsWith('/yazdir')}/>:<QuoteList/>}</div>;
}
function QuoteDetail({id,print}:{id:number;print:boolean}){
 const [params,setParams]=useSearchParams(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState('');
 const revision=params.get('revision');
 const {data,error:loadError,loading,reload}=useRemoteResource<QuoteDoc>(`/quotes/${id}`+(revision?'?revision='+revision:''));
 async function status(value:string){if(!data||busy)return;setBusy(true);setError('');try{await api(`/quotes/${id}/status`,{method:'POST',body:JSON.stringify({status:value,expectedRevision:data.quote.current_revision,expectedStatus:data.quote.status,note})});setNote('');reload();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 if(!data)return <ListLoadStatus loading={loading} error={loadError} onRetry={reload}/>;
 const revisionState=data.events.find(e=>e.revision===data.revision)?.status||'DRAFT';
 const {quote:q,payload:p}=data,allQuantified=p.items.every(r=>r.quantity!==null),current=data.revision===q.current_revision;
 return <><div className="page-head no-print"><div><h1>{q.number} / Revizyon {data.revision}</h1><p>{companies[q.company].name} · {quoteStatuses[revisionState]} · {p.buyer?.name}</p></div><div className="head-actions"><NavLink className="mini-btn" to="/teklifler">Tekliflere dön</NavLink>{print?<button className="primary-btn" onClick={()=>window.print()}>Yazdır / PDF kaydet</button>:<NavLink className="mini-btn" to={`/teklifler/${id}/yazdir?revision=${data.revision}`}>Teklif PDF</NavLink>}{q.canEdit&&!q.converted_sale_id&&<NavLink className="mini-btn" to={`/teklifler/${id}/revizyon`}>Yeni revizyon hazırla</NavLink>}</div></div>
 {!print&&<section className="panel pad no-print"><label className="field"><span>Gönderilen / önceki sürümler</span><select value={data.revision} onChange={e=>{const next=new URLSearchParams(params);next.set('revision',e.target.value);setParams(next);}}>{data.revisions.map(r=><option key={r.revision} value={r.revision}>Revizyon {r.revision} · {date(r.createdAt)} · {r.createdBy}</option>)}</select></label>{p.validUntil<businessToday()&&!q.converted_sale_id&&<p className="info-note">Bu sürümün geçerlilik süresi dolmuş. Siparişe dönüştürmeden önce yeni revizyon hazırlayın.</p>}{!current&&<p className="info-note">Geçmiş sürümü inceliyorsunuz. Buradaki fiyatlar ve koşullar korunur.</p>}
 </section>}
 {!print&&<QuoteWorkflow doc={data} note={note} onNote={setNote} onStatus={status} busy={busy} error={error}/>}
 {p.issuer?.confirmed===false&&<p className="info-note">Düzenleyen şirket bilgileri teyit bekliyor. <NavLink to="/ihracat-ayarlar">Firma ayarlarını tamamlayın</NavLink>.</p>}
 <article className="panel pad quote-document"><header><h2>{p.issuer?.legalName}</h2><p>{p.issuer?.address}</p><p>{p.issuer?.tax}</p><h1>QUOTATION</h1><p>{q.number} · Revision {data.revision} · {p.quoteDate}</p></header><section><h3><RecordLink kind="customer" id={p.customerId}>{p.buyer?.name}</RecordLink></h3><p>{p.buyer?.address} {p.buyer?.country}</p><p>Attention: {p.contact||'—'} · {p.buyer?.email} · {p.buyer?.phone}</p></section>
 <div className="table-wrap"><table><thead><tr>{p.items.some(r=>r.photos?.length)&&<th>Photo</th>}<th>Model / Code</th><th>Description</th><th>Quantity</th><th>Unit price</th>{allQuantified&&<th>Total</th>}</tr></thead><tbody>{p.items.map((r,i)=><tr key={i}>{p.items.some(r=>r.photos?.length)&&<td>{r.photos?.[0]&&<img src={productImageUrl(r.photos[0].url)} alt={r.photos[0].caption||r.description} style={{width:125,height:105,objectFit:"contain"}}/>}</td>}<td><RecordLink kind="product" id={r.productId}>{r.model||r.code}</RecordLink></td><td><RecordLink kind="product" id={r.productId}>{r.description}</RecordLink></td><td>{r.quantity===null?'On request':r.quantity+' '+(r.unit||'')}</td><td>{money(r.unitPrice,p.currency)}</td>{allQuantified&&<td>{money((r.quantity||0)*r.unitPrice,p.currency)}</td>}</tr>)}</tbody></table></div>{allQuantified?<h3>Total: {money(total(p),p.currency)}</h3>:<p>Unit price offer. Quantities and order total will be confirmed upon order.</p>}
 <h3>Terms and conditions</h3><p><b>Payment:</b> {foreignTermsEnglish(p.foreignPaymentTerms)}</p><p><b>Delivery:</b> {p.deliveryType}</p><p><b>Loading place:</b> {p.loadingPlace||'—'}</p><p><b>Delivery / loading time:</b> {p.deliveryTime||'To be confirmed'}</p><p><b>Valid until:</b> {p.validUntil}</p>{p.notes&&<p style={{whiteSpace:'pre-wrap'}}>{p.notes}</p>}<footer><p>{p.preparedBy} · {p.issuer?.legalName}</p></footer></article>
 {!print&&<section className="panel pad"><h2>Teklif işlem geçmişi</h2>{data.events.map(e=><p key={e.id}><NavLink to={`/teklifler/${id}?revision=${e.revision}&company=${q.company}`}>Revizyon {e.revision}</NavLink> · {quoteStatuses[e.status]} · {e.actor} · {date(e.created_at)}{e.note?' · '+e.note:''}</p>)}</section>}</>;
}

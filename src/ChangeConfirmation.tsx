import {useEffect,useRef,useState} from 'react';
import {registerChangeConfirmation,type ChangeRequest} from './changeConfirmationService';
export function ChangeConfirmation(){
 const [request,setRequest]=useState<ChangeRequest|null>(null);const [reason,setReason]=useState('');
 const pending=useRef<((value:string|null)=>void)|null>(null);const previousFocus=useRef<HTMLElement|null>(null);
 useEffect(()=>{const unregister=registerChangeConfirmation(input=>{
  // A second save cannot replace a confirmation already being reviewed.
  if(pending.current)return Promise.resolve(null);
  previousFocus.current=document.activeElement as HTMLElement|null;setReason(input.reason);setRequest(input);
  return new Promise(resolve=>{pending.current=resolve;});
 });return ()=>{unregister();pending.current?.(null);pending.current=null;};},[]);
 function finish(value:string|null){const resolve=pending.current;pending.current=null;setRequest(null);resolve?.(value);previousFocus.current?.focus();}
 if(!request)return null;
 const kind=request.path.split('/')[1];const label=({customers:'Cari',sales:'Sipariş',shipments:'Sevkiyat',products:'Ürün',receipts:'Tahsilat',instruments:'Çek / senet',quotes:'Teklif','export-files':'İhracat dosyası','export-documents':'İhracat belgesi','export-settings':'Firma bilgileri',admin:'Kullanıcı veya yetki'} as Record<string,string>)[kind]||'Kayıt';
 return <div className="overpayment-backdrop"><form className="overpayment-dialog" role="alertdialog" aria-modal="true" aria-labelledby="change-confirm-title" onSubmit={e=>{e.preventDefault();if(reason.trim().length>=3)finish(reason.trim());}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();finish(null);}if(e.key==='Tab'){const nodes=e.currentTarget.querySelectorAll<HTMLElement>('textarea,button');const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}}>
 <span className="eyebrow">DEĞİŞİKLİK ONAYI</span><h2 id="change-confirm-title">Bu işlemi yapmak istediğinize emin misiniz?</h2><p><strong>{label}</strong> üzerinde hazırladığınız işlem uygulanacak. Devam etmeden önce formdaki bilgileri kontrol edin. İşlem yetkiniz ve kaydın güncel durumu sunucuda tekrar kontrol edilir.</p><p>Finansal düzeltmeler mevcut revizyon ve ters kayıt kurallarıyla yapılır. İşlemi yapan kişi, tarih ve aşağıdaki gerekçe işlem geçmişine kaydedilir.</p>
 {request.rows.length>0&&<div style={{maxHeight:220,overflow:'auto'}}><table><thead><tr><th>Alan</th><th>Önceki değer *</th><th>Kaydedilecek değer</th></tr></thead><tbody>{request.rows.map(row=><tr key={row.label}><td>{row.label}</td><td>{row.before}</td><td>{row.after}</td></tr>)}</tbody></table><small>* Önceki değer form tarafından sağlanmadığında — gösterilir. Sipariş kalemleri ve ödeme planının tamamını formdan kontrol edin.</small></div>}
 <label>Değişiklik / işlem gerekçesi<textarea autoFocus required minLength={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Örnek: Alıcının talebiyle teslim bilgileri düzeltildi."/></label>
 <div className="head-actions"><button type="button" className="mini-btn" onClick={()=>finish(null)}>Vazgeç</button><button className="primary-btn" disabled={reason.trim().length<3}>Evet, işlemi uygula</button></div></form></div>;
}

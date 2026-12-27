import { useState } from 'react';
import { api } from './api';
import {useRemoteResource} from './useRemoteResource';

export function ForeignCustomerImport({onImported}:{onImported:()=>void}) {
  const {data:catalog,reload}=useRemoteResource<{initialized:boolean;total:number;active:number;review:{name:string;reason:string}[]}>('/customers/foreign-catalog/status');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [skipped,setSkipped]=useState<{name:string;reason:string}[]>([]);
  async function run(){
    setBusy(true);setError('');setMessage('');setSkipped([]);
    try {
      const result=await api<{message:string;skipped:{name:string;reason:string}[]}>('/customers/foreign-catalog/import',{method:'POST'});
      setMessage(result.message);setSkipped(result.skipped);reload();onImported();
    } catch(e){setError((e as Error).message);} finally{setBusy(false);}
  }
  return <section className="panel pad">
    <details><summary>Yurt dışı cari katalog yönetimi{catalog?.initialized?` · ${catalog.total} kayıt eşleştirilmiş`:""}</summary>
      <p className="info-note">Katalog uygulamanın ilk açılışında otomatik hazırlanır. Tekrar aktarım normal kullanım için gerekli değildir. Firmaları sıfır bakiyeyle ekler; eşleşen carilerin bakiyesini, geçmişini ve aktif/pasif durumunu korur. Tekrar çalıştırmak aynı firmaları yeniden oluşturmaz.</p>
      <p>Aktarılan firmalar aşağıdaki cari kartlarında görünür. Cari adına tıklayarak hesap, sipariş ve sevkiyat işlemlerine ulaşabilirsiniz.</p>
      <button type="button" className="mini-btn" disabled={busy} onClick={run}>{busy?'Aktarılıyor…':'Listedeki carileri ekle / eşleştir'}</button>
    </details>
    {message&&<p role="status">{message}</p>}{error&&<p className="error-box" role="alert">{error}</p>}
    {(skipped.length?skipped:catalog?.review||[]).length>0&&<ul>{(skipped.length?skipped:catalog?.review||[]).map(c=><li key={c.name}>{c.name}: {c.reason}</li>)}</ul>}
  </section>;
}

import {marketLabels,orderKindLabels} from './businessFilters';
import {useSearchParams} from 'react-router-dom';
import {BusinessNavLink as NavLink} from './BusinessFilterControls';
import {useRemoteResource} from './useRemoteResource';
import {ListLoadStatus} from './ListLoadStatus';
import {ReportTabs} from './UnbackedReport';
import {RecordLink} from './RecordLink';
import {MoneyInput} from './OrderTools';
import {businessToday} from './businessDate';
import {downloadCsv} from './csv';
import {money} from './types';
type Row={customerId:number;customerCode:string;customerName:string;active:number;orderCount:number;lastOrderDate:string|null;salesTry:number;returnsTry:number;netSalesTry:number};
type Report={from:string;to:string;rows:Row[];summary:{customers:number;orderingCustomers:number;orders:number;salesTry:number;returnsTry:number;netSalesTry:number}};
export function AgroReport(){
 const [params,setParams]=useSearchParams(),today=businessToday();
 const from=params.get('from')||`${today.slice(0,4)}-01-01`,to=params.get('to')||today;
 const inputCost=Number(params.get('agroCost')||0);
 const cost=Number.isFinite(inputCost)&&inputCost>=0&&inputCost<=1e12?inputCost:0;
 const query=new URLSearchParams({from,to,leadSource:'AGRO'});for(const key of ['market','orderKind']){const value=params.get(key);if(value)query.set(key,value);}
 const {data,error,loading,reload}=useRemoteResource<Report>(from>to?null:'/reports/agro?'+query);
 const change=(key:string,value:string)=>{const next=new URLSearchParams(params);next.set(key,value);setParams(next);};
 const orders=(id?:number)=>{const q=new URLSearchParams(query);q.delete('from');q.delete('to');q.set('baslangic',from);q.set('bitis',to);q.set('durum','APPROVED_TOTAL');if(id)q.set('customerId',String(id));return '/satislar?'+q;};
 return <>
  <header className="page-head"><div><span className="eyebrow">RAPORLAR</span><h1>Agro katkısı</h1><p>Agro üzerinden edinilen carilerin sipariş ve satış katkısı.</p></div><div className="head-actions no-print"><button className="mini-btn" disabled={!data||loading} onClick={()=>data&&downloadCsv('celmak-agro-katkisi.csv',['Cari kodu','Cari','Durum','Sipariş sayısı','Son sipariş tarihi','Satış TL (KDV dahil)','İade TL (KDV dahil)','Net satış TL (KDV hariç)'],data.rows.map(r=>[r.customerCode,r.customerName,r.active?'Aktif':'Pasif',r.orderCount,r.lastOrderDate,r.salesTry,r.returnsTry,r.netSalesTry]))}>Cari kırılımını CSV indir</button><button className="primary-btn" disabled={!data||loading} onClick={()=>window.print()}>Yazdır / PDF</button></div></header>
  <div className="no-print"><ReportTabs/></div>
  <section className="panel report-filters no-print"><label className="field"><span>Başlangıç</span><input type="date" value={from} max={to} onChange={e=>change('from',e.target.value)}/></label><label className="field"><span>Bitiş</span><input type="date" value={to} min={from} onChange={e=>change('to',e.target.value)}/></label><label className="field"><span>Bu dönem için ödediğiniz Agro ücreti · TL</span><MoneyInput value={cost} onChange={value=>change('agroCost',String(value))}/><small>Yalnızca karşılaştırma içindir; muhasebeye gider kaydı oluşturmaz.</small></label></section>
  <p className="info-note">{from} – {to} · {marketLabels[params.get('market')||'ALL']} · {orderKindLabels[params.get('orderKind')||'ALL']}. Onaylı/kesinleşmiş siparişler, sipariş tarihine göre seçilir. İlgili iadeler net satıştan düşülür; TL karşılıkları siparişin kayıtlı kuruyla hesaplanır. Cari sayısı bugünkü Agro işaretlerini kapsar; pasif carilerin geçmiş satışları korunur. Satış tutarı, tahsil edilmiş para anlamına gelmez.</p>
  {from>to&&<p className="error-box">Başlangıç tarihi bitişten sonra olamaz.</p>}<ListLoadStatus loading={loading} error={error} onRetry={reload}/>
  {data&&<>
   <div className="metric-grid"><a className="metric drill-card" href="#agro-cariler"><small>Agro carisi · toplam</small><strong>{data.summary.customers}</strong></a><NavLink className="metric drill-card" to={orders()}><small>Dönemde sipariş veren cari</small><strong>{data.summary.orderingCustomers}</strong></NavLink><NavLink className="metric drill-card" to={orders()}><small>Sipariş sayısı</small><strong>{data.summary.orders}</strong></NavLink><NavLink className="metric drill-card" to={orders()}><small>Net satış · KDV hariç, iadeler düşülmüş</small><strong>{money(data.summary.netSalesTry)}</strong></NavLink></div>
   <section className="panel pad"><h2>Agro ücretini satış katkısıyla karşılaştır</h2><p>Seçilen dönem Agro ücreti: <b>{money(cost)}</b></p>{cost>0&&data.summary.netSalesTry>0?<><p>Agro ücreti / net satış: <b>%{(cost/data.summary.netSalesTry*100).toLocaleString('tr-TR',{maximumFractionDigits:2})}</b></p><p>1 TL Agro ücretine karşılık <b>{(data.summary.netSalesTry/cost).toLocaleString('tr-TR',{maximumFractionDigits:2})} TL net satış</b>.</p></>:<p>{cost<=0?'Karşılaştırmak için seçtiğiniz döneme ait Agro ücretini girin.':'Bu dönemde pozitif net satış olmadığından oran hesaplanmıyor.'}</p>}<p className="info-note">Bu bir net kâr veya yatırım getirisi hesabı değildir. Ürün, üretim, sevkiyat ve diğer maliyetler bilinmeden kâr hesaplanamaz. Agro işareti edinme kaynağını belirtir; satışın yalnızca Agro sayesinde oluştuğunu kanıtlamaz.</p></section>
   <div className="head-actions no-print"><NavLink className="mini-btn" to={'/cari-hareketler?'+query}>Agro carilerinin hesap ve sevkiyat hareketlerini incele</NavLink></div>
   <section className="panel" id="agro-cariler"><div className="table-wrap"><table><thead><tr><th>Cari</th><th>Sipariş</th><th>Son sipariş</th><th>Satış · KDV dahil</th><th>İade · KDV dahil</th><th>Net satış · KDV hariç</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.customerId}><td><RecordLink kind="customer" id={r.customerId}>{r.customerName}</RecordLink><small>{r.customerCode}{!r.active?' · Pasif':''}</small></td><td><NavLink to={orders(r.customerId)}>{r.orderCount}</NavLink></td><td>{r.lastOrderDate||'—'}</td><td>{money(r.salesTry)}</td><td>{money(r.returnsTry)}</td><td><NavLink to={orders(r.customerId)}>{money(r.netSalesTry)}</NavLink></td></tr>)}</tbody></table></div>{!data.rows.length&&<p className="empty-inline">Bu kapsamda Agro işaretli müşteri yok. Cari kartından kaynağı işaretleyebilirsiniz.</p>}</section>
  </>}
 </>;
}

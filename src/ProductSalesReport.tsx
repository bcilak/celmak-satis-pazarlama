import {useSearchParams} from 'react-router-dom';
import {BusinessNavLink as NavLink} from './BusinessFilterControls';
import {useRemoteResource} from './useRemoteResource';
import {ListLoadStatus} from './ListLoadStatus';
import {ReportTabs} from './UnbackedReport';
import {RecordLink} from './RecordLink';
import {businessToday} from './businessDate';
import {marketLabels,orderKindLabels} from './businessFilters';
import {downloadCsv} from './csv';
import {money} from './types';
type Row={customerId:number;customerCode:string;customerName:string;isForeign:number;country:string|null;productId:number;productCode:string;productName:string;productGroup?:string;productSubgroup?:string;unit:string;orderKind:string;isCustom:number;quantity:number;returnedQuantity:number;shippedQuantity:number;tryTotal:number;orderCount:number;saleIds:string};
type Report={from:string;to:string;includePending:boolean;rows:Row[]};
const number=(n:number)=>n.toLocaleString('tr-TR',{maximumFractionDigits:4});
export function ProductSalesReport(){
 const [params,setParams]=useSearchParams(),today=businessToday();
 const from=params.get('from')||`${today.slice(0,4)}-01-01`,to=params.get('to')||today,pending=params.get('includePending')==='true';
 const errorDate=from>to?'Başlangıç tarihi bitiş tarihinden sonra olamaz.':'';
 const filters=new URLSearchParams(params);filters.set('from',from);filters.set('to',to);
 const {data,error,loading,reload}=useRemoteResource<Report>(errorDate?null:'/reports/products?'+filters.toString());
 const rows=data?.rows||[];
 const pageSize=50,page=Math.max(1,Math.min(Math.trunc(Number(params.get("page")))||1,Math.ceil(rows.length/pageSize)||1));
 const units=new Map<string,{net:number;shipped:number}>();
 for(const r of rows){const unit=(r.unit||'Adet').trim().toLocaleUpperCase('tr'),g=units.get(unit)||{net:0,shipped:0};g.net+=r.quantity-r.returnedQuantity;g.shipped+=r.shippedQuantity;units.set(unit,g);}
 const orderIds=new Set(rows.flatMap(r=>(r.saleIds||'').split(',').filter(Boolean)));
 const link=(r?:Row)=>{const q=new URLSearchParams(params);q.set('baslangic',from);q.set('bitis',to);q.set('durum',pending?'REPORT_TOTAL':'APPROVED_TOTAL');q.delete('from');q.delete('to');q.delete('includePending');if(r){q.set('customerId',String(r.customerId));q.set('productId',String(r.productId));q.set('orderKind',r.orderKind);}return '/satislar?'+q;};
 const shipmentLink=(r:Row)=>{const q=new URLSearchParams();q.set('customerId',String(r.customerId));q.set('productId',String(r.productId));q.set('orderKind',r.orderKind);q.set('orderFrom',from);q.set('orderTo',to);q.set('durum','DELIVERED');return '/sevkiyatlar?'+q;};
 const change=(k:string,v:string)=>{const q=new URLSearchParams(params);if(v)q.set(k,v);else q.delete(k);if(k!=="page")q.delete("page");setParams(q);};
 const exportRows=()=>downloadCsv('celmak-urun-siparis-raporu.csv',['Cari kodu','Cari','Bölge','Ülke','Sipariş türü','Parça / ürün kodu','Ürün','Kategori','Alt kategori','Siparişe özel','Birim','Sipariş miktarı','İade','Net miktar','Teslim edilen (brüt)','Net tutar TL','Sipariş sayısı'],rows.map(r=>[r.customerCode,r.customerName,r.isForeign?'Yurt dışı':'Yurt içi',r.country,orderKindLabels[r.orderKind],r.productCode,r.productName,r.productGroup,r.productSubgroup,r.isCustom?'Evet':'Hayır',r.unit,r.quantity,r.returnedQuantity,r.quantity-r.returnedQuantity,r.shippedQuantity,r.tryTotal,r.orderCount]));
 return <>
  <header className="page-head"><div><span className="eyebrow">RAPORLAR</span><h1>Ürün ve sipariş raporu</h1><p>Ana mamul, yedek parça ve siparişe özel ürünlerin cari bazında satış ve teslim miktarları.</p></div><div className="head-actions no-print"><button className="mini-btn" disabled={!data||loading} onClick={exportRows}>Filtredeki raporu CSV indir</button><button className="primary-btn" disabled={!data||loading} onClick={()=>window.print()}>Bu sayfayı yazdır / PDF</button></div></header>
  <div className="no-print"><ReportTabs/></div>
  <section className="panel report-filters no-print"><label className="field"><span>Başlangıç</span><input type="date" value={from} max={to} onChange={e=>change('from',e.target.value)}/></label><label className="field"><span>Bitiş</span><input type="date" value={to} min={from} onChange={e=>change('to',e.target.value)}/></label><label className="check-field"><input type="checkbox" checked={pending} onChange={e=>change('includePending',String(e.target.checked))}/>Onay bekleyenleri de dahil et</label></section>
  <p className="info-note">{from} – {to} · {marketLabels[params.get('market')||'ALL']} · {orderKindLabels[params.get('orderKind')||'ALL']} · {pending?'Onaylı ve onay bekleyen':'Onaylı'} siparişler. Sipariş tarihine göre hesaplanır; iadeler net miktar ve tutardan düşülür. Teslim miktarı, seçilen siparişlerin tüm teslimatlarını kapsar ve brüttür. Farklı birimler birbirine eklenmez.</p>
  {errorDate&&<p className="error-box">{errorDate}</p>}<ListLoadStatus loading={loading} error={error} onRetry={reload}/>
  {data&&<><div className="metric-grid"><NavLink className="metric drill-card" to={link()}><small>Sipariş sayısı</small><strong>{orderIds.size}</strong></NavLink><NavLink className="metric drill-card" to={link()}><small>Net tutar · TL</small><strong>{money(rows.reduce((t,r)=>t+r.tryTotal,0))}</strong></NavLink><NavLink className="metric drill-card" to={link()}><small>Cari sayısı</small><strong>{new Set(rows.map(r=>r.customerId)).size}</strong></NavLink><NavLink className="metric drill-card" to={link()}><small>Farklı ürün / parça</small><strong>{new Set(rows.map(r=>r.productId)).size}</strong></NavLink></div>
  {units.size>0&&<section className="panel report-unit-totals"><b>Birim bazında miktarlar</b>{Array.from(units,([unit,v])=><p key={unit}>{unit}: net {number(v.net)} · teslim edilen {number(v.shipped)}</p>)}</section>}
  <p className="print-only">Tablo sayfası {page} / {Math.max(1,Math.ceil(rows.length/pageSize))}; özetler tüm filtreyi kapsar.</p><section className="panel"><div className="table-wrap"><table><thead><tr><th>Cari / ülke</th><th>Tür / ürün</th><th>Birim</th><th>Net miktar</th><th>İade</th><th>Teslim (brüt)</th><th>Net tutar TL</th><th>Sipariş</th></tr></thead><tbody>{rows.slice((page-1)*pageSize,page*pageSize).map(r=><tr key={`${r.customerId}-${r.productId}-${r.orderKind}`}><td><RecordLink kind="customer" id={r.customerId}>{r.customerName}</RecordLink><small>{r.isForeign?'Yurt dışı':'Yurt içi'} · {r.country||'Ülke belirtilmedi'}</small></td><td><small>{orderKindLabels[r.orderKind]}{r.isCustom?' · Siparişe özel':''}</small><RecordLink kind="product" id={r.productId}>{r.productName}</RecordLink><small>{r.productCode}</small>{r.productGroup&&<small>{[r.productGroup,r.productSubgroup].filter(Boolean).join(" / ")}</small>}</td><td>{r.unit}</td><td><NavLink to={link(r)}>{number(r.quantity-r.returnedQuantity)}</NavLink></td><td>{number(r.returnedQuantity)}</td><td><NavLink to={shipmentLink(r)}>{number(r.shippedQuantity)}</NavLink></td><td><NavLink to={link(r)}>{money(r.tryTotal)}</NavLink></td><td><NavLink to={link(r)}>{r.orderCount} sipariş</NavLink></td></tr>)}</tbody></table></div><div className="head-actions no-print"><span>{rows.length} satır · {page} / {Math.max(1,Math.ceil(rows.length/pageSize))}</span><button className="mini-btn" disabled={page<=1} onClick={()=>change("page",String(page-1))}>Önceki</button><button className="mini-btn" disabled={page*pageSize>=rows.length} onClick={()=>change("page",String(page+1))}>Sonraki</button></div>{!rows.length&&<p className="empty-inline">Seçilen filtrelere uygun sipariş bulunamadı.</p>}</section></>}
 </>;
}

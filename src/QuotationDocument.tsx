import type {QuoteDoc} from './quoteTypes';
import {quotationLogos} from './documentBranding';
import {productImageUrl} from './productImages';
import {foreignTermsEnglish} from './foreignPayments';
import {RecordLink} from './RecordLink';
import {companies} from './companies';
import './quotationDocument.css';
const amount=(v:number,currency:string)=>new Intl.NumberFormat('de-DE',{style:'currency',currency}).format(v);
const quantity=(v:number)=>new Intl.NumberFormat('en-GB',{maximumFractionDigits:6}).format(v);
export function QuotationDocument({doc}:{doc:QuoteDoc}){
 const {payload:p,quote:q}=doc,known=p.items.length>0&&p.items.every(i=>i.quantity!==null),issuer=p.issuer,year=(p.quoteDate||'').slice(0,4),date=(p.quoteDate||'').split('-').reverse().join('.');
 return <article className="supplied-quotation" data-quote-template="provided-quotation-v1" aria-label="Quotation belgesi">
 <div className="quotation-page-date">{date}</div>
 <header className="quotation-source-header"><img className="quotation-company-logo" src={quotationLogos[q.company]} alt={companies[q.company].name+' logosu'}/><div><h1>QUOTATION {year}</h1><dl><div><dt>Company:</dt><dd><RecordLink kind="customer" id={p.customerId}>{p.buyer?.name}</RecordLink></dd></div><div><dt>Address:</dt><dd>{p.buyer?.address} {p.buyer?.country}</dd></div><div><dt>ATT:</dt><dd>{p.contact||'—'}</dd></div><div><dt>Tel:</dt><dd>{p.buyer?.phone||'—'}</dd><dt>VAT:</dt><dd>{p.buyer?.taxNumber||'—'}</dd></div><div><dt>e-mail:</dt><dd>{p.buyer?.email||'—'}</dd></div></dl></div></header>
 <section className="quotation-source-products" aria-label="Teklif ürünleri">{p.items.map((r,i)=><div className="quotation-source-product" key={i}><div className="quotation-product-picture">{r.photos?.[0]&&<img src={productImageUrl(r.photos[0].url)} alt={r.photos[0].caption||r.description}/>}</div><div className="quotation-product-description"><RecordLink kind="product" id={r.productId}><b>{r.description}</b><br/>({r.model||r.code})</RecordLink>{r.quantity!==null&&<p>Quantity: {quantity(r.quantity)} {r.unit||''}</p>}</div><div className="quotation-product-price"><strong>{amount(r.unitPrice,p.currency)}</strong>{r.quantity!==null&&<small>Total: {amount(r.quantity*r.unitPrice,p.currency)}</small>}</div></div>)}</section>
 {known&&<p className="quotation-grand-total">Total: {amount(p.items.reduce((sum,r)=>sum+r.quantity!*r.unitPrice,0),p.currency)}</p>}
 <section className="quotation-source-notes"><h2>Notes:</h2><ul><li><b>Payment:</b> {foreignTermsEnglish(p.foreignPaymentTerms)}</li><li><b>Delivery type:</b> {p.deliveryType}</li><li><b>Delivery / Loading time:</b> {p.deliveryTime||'To be confirmed'}</li><li><b>Land of loading:</b> {p.loadingPlace||'To be confirmed'}</li><li><b>Valid until:</b> {p.validUntil}</li></ul>{!known&&<p>Unit price offer. Quantities and order total will be confirmed upon order.</p>}{p.notes&&<p className="quotation-free-notes">{p.notes}</p>}</section>
 <footer className="quotation-source-footer"><div><b>{issuer?.legalName||companies[q.company].name}</b><p>{issuer?.address}</p></div><div><p>{issuer?.tax?'VAT: '+issuer.tax:''}</p><p>{issuer?.mersis?'Mersis: '+issuer.mersis:''}</p><p>{issuer?.registry?'Trade registry: '+issuer.registry:''}</p></div></footer>
 <p className="quotation-trace">{q.number} · Revision {doc.revision} · {p.preparedBy}</p>
 </article>;
}

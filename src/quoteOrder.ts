import {isForeignEventBasis} from './foreignPayments.ts';
import type {QuoteDoc,QuotePayload} from './quoteTypes';
import type {ForeignTerms} from './foreignPayments';
export type QuoteOrderLine={productId:number;quantity:number;unitPrice:number;vatRate:number;lineKey?:string};
export type QuoteOrderChange={field:string;before:string;after:string;requiresReason:boolean};
export function quoteOrderIssue(doc:QuoteDoc,today:string){
 if(doc.quote.converted_sale_id)return 'Bu teklif zaten siparişe dönüştü. Bağlı siparişi açın.';
 if(!doc.quote.canEdit)return 'Bu tekliften sipariş hazırlama yetkiniz yok.';
 if(doc.payload.validUntil<today)return 'Bu teklif sürümünün geçerlilik süresi doldu. Yeni revizyon hazırlayın.';
 const state=doc.events.find(e=>e.revision===doc.revision)?.status||'DRAFT';
 if(doc.quote.status==='REJECTED'||state==='REJECTED')return 'Reddedilen tekliften sipariş hazırlanamaz. Müşterinin kabulünü kaydedin veya yeni revizyon hazırlayın.';
 if(!['SENT','WAITING','ACCEPTED'].includes(state))return 'Önce bu teklif sürümünü gönderildi olarak işaretleyin.';
 return '';
}
export function quoteOrderNote(p:QuotePayload){return [p.contact&&'İlgili kişi: '+p.contact,p.deliveryType&&'Teslim şekli: '+p.deliveryType,p.loadingPlace&&'Yükleme yeri: '+p.loadingPlace,p.deliveryTime&&'Teslim / yükleme süresi: '+p.deliveryTime,p.notes].filter(Boolean).join('\n');}
export function prepareQuoteOrder(doc:QuoteDoc,activeProductIds:number[],today:string){
 const issue=quoteOrderIssue(doc,today);if(issue)throw new Error(issue);
 const missing=doc.payload.items.filter(i=>!activeProductIds.includes(i.productId));
 if(missing.length)throw new Error('Teklifteki şu ürünler aktif katalogda bulunamadı: '+missing.map(i=>i.model||i.code||i.description).join(', ')+'. Ürünler sessizce atlanmadı; katalog durumunu kontrol edin.');
 const terms=structuredClone(doc.payload.foreignPaymentTerms);terms.rows=terms.rows.map(row=>({...row,baseDate:isForeignEventBasis(row.basis)?'':row.baseDate}));
 return {customerId:doc.payload.customerId,company:doc.quote.company,orderKind:doc.payload.orderKind,currency:doc.payload.currency,exchangeRate:doc.payload.exchangeRate,foreignPaymentTerms:terms,note:quoteOrderNote(doc.payload),orderDate:today,advanceAmount:0,downPayment:0,lines:doc.payload.items.map((i,n)=>({lineKey:`quote-${doc.quote.id}-${doc.revision}-${n}`,productId:i.productId,quantity:i.quantity??0,unitPrice:i.unitPrice,vatRate:0}))};
}
export function quoteOrderChanges(p:QuotePayload,order:{items:{productId:number;quantity:number;unitPrice:number}[];currency:string;exchangeRate:number;foreignPaymentTerms?:ForeignTerms;note?:string}):QuoteOrderChange[]{
 const changes:QuoteOrderChange[]=[];const add=(field:string,before:unknown,after:unknown,requiresReason=true)=>changes.push({field,before:String(before),after:String(after),requiresReason});
 if(p.currency!==order.currency)add('Para birimi',p.currency,order.currency);
 if(p.exchangeRate!==order.exchangeRate)add('İşlem kuru',p.exchangeRate,order.exchangeRate,false);
 for(const original of p.items){
  const label=original.model||original.code||original.name||original.description;
  const lines=order.items.filter(i=>i.productId===original.productId);
  if(!lines.length){add(label+' — ürün',original.description,'Siparişten çıkarıldı');continue;}
  const qty=Number(lines.reduce((s,i)=>s+i.quantity,0).toFixed(6));
  if(original.quantity===null&&qty>0)add(label+' — miktar','Teklifte belirtilmemiş',qty,false);
  else if(original.quantity!==null&&original.quantity!==qty)add(label+' — miktar',original.quantity,qty);
  if(lines.some(i=>i.unitPrice!==original.unitPrice))add(label+' — birim fiyat',original.unitPrice+' '+p.currency,[...new Set(lines.map(i=>i.unitPrice+' '+order.currency))].join(' / '));
 }
 for(const line of order.items.filter(i=>!p.items.some(original=>original.productId===i.productId)))add('Eklenen ürün #'+line.productId,'Teklifte yok',line.quantity+' × '+line.unitPrice+' '+order.currency);
 const contractual=(terms:ForeignTerms)=>JSON.stringify({condition:terms.condition,rows:terms.rows.map(r=>({...r,baseDate:isForeignEventBasis(r.basis)?'':r.baseDate}))});
 if(order.foreignPaymentTerms&&contractual(p.foreignPaymentTerms)!==contractual(order.foreignPaymentTerms))add('Ödeme koşulları','Teklifteki ödeme planı','Siparişte düzenlendi');
 if(order.note!==undefined&&quoteOrderNote(p)!==order.note)add('Teslimat / teklif notları',quoteOrderNote(p)||'—',order.note||'—');
 return changes;
}

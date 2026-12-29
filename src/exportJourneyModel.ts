import type {ExportFile,ExportFileDetail,ExportDocumentType} from './exportTypes';
export type JourneyKey='QUOTE'|'PROFORMA'|'ORDER'|'INVOICE'|'SHIPMENT'|'PACKING'|'REVIEW';
export const journeyLabels:Record<JourneyKey,string>={QUOTE:'Teklif (isteğe bağlı)',PROFORMA:'Proforma',ORDER:'Sipariş',INVOICE:'Commercial invoice / ticari fatura',SHIPMENT:'Sevkiyat',PACKING:'Packing list / paketleme listesi',REVIEW:'Son kontrol'};
export type JourneyStep={key:JourneyKey;title:string;status:'done'|'draft'|'waiting'|'optional'|'ready';state:string;description:string;href:string;action:string};
export function exportJourney(file:ExportFile,detail?:ExportFileDetail,canShip=false){
 const base=`/ihracat-dosyalari/${file.id}?company=${file.company}`,editable=file.canEdit!==false,docs=(detail?.documents||file.progressDocuments||[]).filter(d=>d.status!=='CANCELLED');
 const sales=detail?.sales||[],shipments=detail?.shipments.filter(h=>h.status!=='CANCELLED'),saleCount=detail?sales.length:(file.saleCount||0),shipmentCount=shipments?shipments.length:(file.shipmentCount||0),delivered=shipments?shipments.filter(h=>h.status==='DELIVERED').length:(file.deliveredCount||0);
 const docStep=(type:ExportDocumentType,key:JourneyKey,description:string):JourneyStep=>{
  const list=docs.filter(d=>d.type===type).sort((a,b)=>b.id-a.id),draft=list.find(d=>d.currentRevision!==d.issuedRevision||d.status!=='ISSUED'),doc=draft||list[0],available=type==='PROFORMA'||saleCount>0&&(type!=='PACKING'||shipmentCount>0);
  return {key,title:journeyLabels[key],description,status:doc?(draft?'draft':'done'):available?'ready':'waiting',state:doc?(draft?'Taslak / revizyon tamamlanacak':`${list.length} belge kesinleşti`):available?'Henüz hazırlanmadı':type==='PACKING'?'Önce sipariş ve sevkiyat gerekli':'Önce mevcut siparişi bu kayda ekleyin',href:doc?`/ihracat-belgeleri/${doc.id}?company=${file.company}`:available&&editable?`/ihracat-dosyalari/${file.id}/belge-yeni?type=${type}&company=${file.company}`:base+(saleCount?'#bagli-kayitlar':'#siparis-bagla'),action:doc?(draft?'Taslağı aç ve tamamla':'Belgeyi aç / PDF al'):available&&editable?key==='INVOICE'?'Commercial invoice hazırla':key==='PACKING'?'Packing list hazırla':'Proforma hazırla':available?'Kayıttaki belgeleri incele':'Gerekli kayıtları aç'};
 };
 const quoteStates:Record<string,string>={DRAFT:'Teklif taslak',SENT:'Gönderildi, dönüş bekleniyor',WAITING:'Müşteri dönüşü bekleniyor',ACCEPTED:'Müşteri kabul etti',REJECTED:'Teklif reddedildi',CONVERTED:'Siparişe dönüştü',EXPIRED:'Geçerlilik süresi doldu'};
 const quote:JourneyStep={key:'QUOTE',title:journeyLabels.QUOTE,status:file.quoteId?(file.quoteStatus==='ACCEPTED'||file.quoteStatus==='CONVERTED'?'done':'draft'):'optional',state:file.quoteId?(quoteStates[file.quoteStatus||'']||'Kaynak teklif var'):'Teklifsiz ilerleyebilirsiniz',description:'Müşteriye ilk ürün/fiyat sunumu. Zorunlu değil; doğrudan proforma hazırlayabilirsiniz.',href:file.quoteId?`/teklifler/${file.quoteId}?revision=${file.quoteRevision||''}&company=${file.company}`:`/teklifler?company=${file.company}&market=FOREIGN&customerId=${file.customerId}`,action:file.quoteId?'Kaynak teklifi aç':'Teklifleri incele (isteğe bağlı)'};
 const proforma=docStep('PROFORMA','PROFORMA','Satış öncesi ürün, fiyat ve ödeme koşullarını gösterir. Teklif veya sipariş olmadan hazırlanabilir.');
 if(saleCount&&!docs.some(d=>d.type==='PROFORMA')){proforma.status='optional';proforma.state='Hazırlanmadı; isterseniz ekleyebilirsiniz';}
 const order:JourneyStep={key:'ORDER',title:journeyLabels.ORDER,status:saleCount?'done':'ready',state:saleCount?`${saleCount} sipariş bu kayıtta`:'Henüz sipariş eklenmedi',description:'Asıl satış kaydıdır. Mevcut SAT numaralı siparişi buraya seçerek ekleyin. Yoksa önce sipariş oluşturun; proforma sipariş oluşturmaz.',href:sales.length===1?`/satislar/${sales[0].id}?company=${file.company}`:base+(saleCount?'#bagli-kayitlar':'#siparis-bagla'),action:saleCount?'Mevcut siparişleri aç':'Mevcut siparişi ekleme alanını aç'};
 const invoice=docStep('INVOICE','INVOICE','Siparişin kesin ürün, miktar ve fiyat belgesidir. Proformadan ayrı hazırlanır.');
 const invoiceSourceItems=detail?.saleItems?.map(i=>({saleItemId:i.saleItemId,quantity:i.available}))||file.invoiceSourceItems;
 const invoiceDocs=docs.filter(d=>d.type==='INVOICE');
 if(invoice.status==='done'&&invoiceSourceItems&&invoiceDocs.every(d=>Array.isArray(d.issuedItems))){
  const invoiced=new Map<number,number>();for(const item of invoiceDocs.flatMap(d=>d.issuedItems||[]))invoiced.set(item.saleItemId,(invoiced.get(item.saleItemId)||0)+item.quantity);
  const uncovered=invoiceSourceItems.filter(i=>i.saleItemId!==null&&i.quantity>(invoiced.get(i.saleItemId)||0)+1e-7);
  if(uncovered.length){invoice.status='ready';invoice.state=`${uncovered.length} sipariş kaleminde commercial invoice miktarı eksik`;invoice.href=editable?`/ihracat-dosyalari/${file.id}/belge-yeni?type=INVOICE&company=${file.company}`:base+'#belgeler';invoice.action=editable?'Kalan miktar için commercial invoice hazırla':'Ticari faturaları incele';}
 }
 const shipment:JourneyStep={key:'SHIPMENT',title:journeyLabels.SHIPMENT,status:shipmentCount?(delivered===shipmentCount?'done':'draft'):saleCount?'ready':'waiting',state:shipmentCount?`${shipmentCount} sevkiyat · ${delivered} teslim edildi`:'Henüz sevkiyat kaydı yok',description:'Gönderilecek ürün ve miktarları belirler. Planlandı, teslim edildi demek değildir. Kısmi gönderiler ayrıca takip edilir.',href:shipments?.length===1?`/sevkiyatlar?kayit=${shipments[0].id}&company=${file.company}`:!shipmentCount&&sales.length===1&&editable&&canShip?`/sevkiyatlar/yeni?saleId=${sales[0].id}&company=${file.company}`:base+'#bagli-kayitlar',action:shipmentCount?'Sevkiyat / teslimatı aç':saleCount&&canShip?'Sevkiyat hazırlamaya geç':saleCount?'Siparişten sevkiyatı takip et':'Önce sipariş ekleyin'};
 const packing=docStep('PACKING','PACKING','Bu sevkiyatın paket, kap, net/brüt kg ve içerik listesidir. Sevkiyat gerekir; ürün fiyatı gösterilmez.');
 const activeShipmentIds=shipments?.map(h=>h.id)||file.activeShipmentIds;
 const packingDocs=docs.filter(d=>d.type==='PACKING');
 if(packing.status==='done'&&activeShipmentIds&&packingDocs.every(d=>Array.isArray(d.issuedShipmentIds))){
  const covered=new Set(packingDocs.flatMap(d=>d.issuedShipmentIds||[]));
  const uncovered=activeShipmentIds.filter(id=>!covered.has(id));
  if(uncovered.length){packing.status='ready';packing.state=`${uncovered.length} sevkiyat için packing list eksik`;packing.href=editable?`/ihracat-dosyalari/${file.id}/belge-yeni?type=PACKING&company=${file.company}`:base+'#belgeler';packing.action=editable?'Eksik sevkiyat için packing list hazırla':'Paketleme belgelerini incele';}
 }
 const steps=[quote,proforma,order,invoice,shipment,packing],draft=steps.find(s=>s.key!=='QUOTE'&&s.key!=='SHIPMENT'&&s.status==='draft');
 let next:JourneyStep;
 if(draft)next=draft;
 else if(!saleCount&&proforma.status!=='done')next=proforma;
 else if(!saleCount)next=order;
 else if(invoice.status!=='done')next=invoice;
 else if(!shipmentCount)next=shipment;
 else if(packing.status!=='done')next=packing;
 else if(delivered<shipmentCount)next={...shipment,action:'Sevkiyat / teslimatı takip et'};
 else next={key:'REVIEW',title:journeyLabels.REVIEW,status:'ready',state:'Kaydedilmiş belgeler hazır',description:'Belge sürümlerini, kısmi gönderileri ve teslimat kayıtlarını kontrol edin. Bu gösterge ödeme veya gümrük işlemlerinin tamamlandığını belirtmez.',href:base+'#belgeler',action:'Belgeleri ve kayıtları kontrol et'};
 return {steps,next};
}

import {exportJourney} from './exportJourneyModel.ts';
import {packingConsistencyIssues} from './packingValidation.ts';
import type {ExportFile,ExportPayload} from './exportTypes';
export function exportStage(f:ExportFile){
 if((f.draftCount||0)>0)return {key:'DRAFT',label:'Tamamlanacak taslak var',next:'Taslak belgeleri kontrol edin'};
 if(!(f.saleCount||0))return {key:'ORDER',label:'Teklif / sipariş hazırlığı',next:'Proformayı hazırlayın veya sipariş bağlayın'};
 if(!(f.shipmentCount||0))return {key:'SHIPMENT',label:'Sevkiyat hazırlığı',next:'Siparişin sevkiyatını hazırlayın'};
 if(!(f.invoiceCount||0)||!(f.packingCount||0)||exportJourney(f).steps.some(s=>['PACKING','INVOICE'].includes(s.key)&&s.status==='ready'))return {key:'DOCUMENTS',label:'Belge hazırlığı',next:'Ticari fatura ve paketleme listesini hazırlayın'};
 return {key:'REVIEW',label:'Belgeleri kontrol edin',next:'Belge sürümlerini ve sevkiyatı kontrol edin'};
}

export function exportDocumentHints(p:ExportPayload,currency:string){
 const missing:{label:string;target:string}[]=[];
 if(!p.date||!p.deliveryType||!p.deliveryPlace)missing.push({label:'Belge tarihi, teslim şekli ve teslim yerini tamamlayın.',target:'belge-temel'});
 if(!p.issuer.confirmed||!p.issuer.legalName||!p.issuer.address)missing.push({label:'Düzenleyen şirketin unvan ve adresini kontrol edip teyidini tamamlayın.',target:'belge-firma'});
 if(!p.buyer.name||!p.buyer.address||!p.buyer.country)missing.push({label:'Alıcının unvan, adres ve ülkesini tamamlayın.',target:'belge-alici'});
 if(!p.items.length)missing.push({label:'Belgeye kaynak ürünleri ekleyin.',target:'belge-urunler'});
 if(p.type!=='PROFORMA'&&p.items.some(i=>!i.quantity||i.quantity<=0))missing.push({label:'Ürünlerin gönderilecek miktarlarını girin.',target:'belge-urunler'});
 if(p.template.showHS&&p.items.some(i=>!i.hsCode))missing.push({label:'HS / GTİP kodu eksik olan ürünleri kontrol edin.',target:'belge-teknik-'+p.items.find(i=>!i.hsCode)!.key});
 if(p.template.showBank&&!p.issuer.banks.some(b=>b.id===p.bankId&&b.currency===currency&&b.confirmed))missing.push({label:'Bu para birimine ait teyitli banka hesabını seçin.',target:'belge-firma'});
 missing.push(...packingConsistencyIssues(p));
 if(p.type==='PACKING'){
  if(!p.shipmentIds.length)missing.push({label:'Paketlenecek kaynak sevkiyatı seçin.',target:'belge-sevkiyatlar'});
  if(!p.packages.length)missing.push({label:'Gerçekte hazırlanan sandık, palet veya kolileri paket grubu olarak ekleyin.',target:'belge-paketler'});
  if(p.packages.some(g=>!g.count||g.netKg===null||g.grossKg===null))missing.push({label:'Paket gruplarının kap sayısı, toplam net ve brüt kg değerlerini girin.',target:'belge-paketler'});
  if(!p.packingConfirmed)missing.push({label:'Gerçek paketleme ile listedeki dağılımın aynı olduğunu kontrol edip teyit edin.',target:'belge-paketler'});
 }
 return missing;
}

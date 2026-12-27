const labels:Record<string,string>={name:'Ad / unvan',formName:'Sipariş formundaki isim',code:'Kod',email:'E-posta',phone:'Telefon',country:'Ülke',city:'İl',address:'Adres',deliveryAddress:'Teslimat adresi',taxNumber:'Vergi numarası',paymentTermDays:'Vade günü',riskLimit:'Risk limiti',amount:'Tutar',balance:'Bakiye',currency:'Para birimi',exchangeRate:'Kur',unit:'Birim',status:'Durum',note:'Not',reason:'Gerekçe',vehiclePlate:'Plaka',driverName:'Şoför',recipientName:'Teslim alan',dispatchNumber:'Sevk belge no',plannedDate:'Planlanan tarih',actualDate:'Gerçekleşme tarihi',baseDate:'Vade başlangıç tarihi',dueDate:'Vade tarihi',date:'Tarih',quantity:'Miktar',unitPrice:'Birim fiyat',vatRate:'KDV oranı',netWeightKg:'Net kg',grossWeightKg:'Brüt kg',englishName:'İngilizce ad',hsCode:'HS kodu',notes:'Açıklama',isForeign:'Yurt dışı',active:'Aktif',acquisitionSource:'Edinme kaynağı',orderDate:'Sipariş tarihi',responsibleUserId:'Sorumlu kullanıcı no'};
function clean(key:string){return key.replace(/_([a-z])/g,(_,c:string)=>c.toUpperCase());}
export function changeFields(value:unknown,prefix=''):Record<string,string>{
 const result:Record<string,string>={};if(!value||typeof value!=='object'||Array.isArray(value))return result;
 for(const [raw,v] of Object.entries(value)){
  const key=clean(raw);if(['technical','customer','sale'].includes(key)&&v&&typeof v==='object'){Object.assign(result,changeFields(v,prefix));continue;}
  if(!labels[key]||v&&typeof v==='object')continue;
  const statuses:Record<string,string>={DRAFT:'Taslak',SENT:'Gönderildi',WAITING:'Dönüş bekleniyor',ACCEPTED:'Kabul edildi',CONVERTED:'Siparişe dönüştü',EXPIRED:'Süresi doldu',PENDING_APPROVAL:'Onay bekliyor',APPROVED:'Onaylandı / kesinleşti',COMPLETED:'Tamamlandı',REJECTED:'Reddedildi',CANCELLED:'İptal edildi',DELIVERED:'Teslim edildi',PLANNED:'Planlandı',PAID:'Ödendi',REVERSED:'Ters kayıtla iptal edildi',REVISION_REQUESTED:'Düzeltme istendi'};
  result[prefix+labels[key]]=v==null||v===''?'—':['active','isForeign'].includes(key)?(v?'Evet':'Hayır'):key==='status'?(statuses[String(v)]||String(v)):typeof v==='boolean'?(v?'Evet':'Hayır'):String(v).slice(0,500);
 }
 return result;
}
export function changeRows(before:unknown,after:unknown){const a=changeFields(before),b=changeFields(after);return Object.keys(b).filter(k=>a[k]!==b[k]).map(label=>({label,before:a[label]??'—',after:b[label]??'—'}));}

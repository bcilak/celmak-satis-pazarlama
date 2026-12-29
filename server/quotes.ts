import {listQuotes} from './quoteListing.ts';
import type {QuoteOrderChange} from '../src/quoteOrder.ts';
import {exportProfile} from './exportProfile.ts';
import {technicalOf,photosOf} from './productTechnical.ts';
import {createHash} from 'node:crypto';
import type {Express,Request} from 'express';
import {z} from 'zod';
import {db,audit,transaction} from './database.ts';
import {currentCompany} from './companyContext.ts';
import {companies} from '../src/companies.ts';
import {businessToday} from '../src/businessDate.ts';
import {foreignTermsSchema} from './foreignPayments.ts';
const schema=z.object({customerId:z.number().int().positive(),orderKind:z.enum(['MACHINE','SPARE_PART']),currency:z.enum(['TRY','EUR','USD']),exchangeRate:z.number().finite().positive(),validUntil:z.string().date(),contact:z.string().trim().max(160).default(''),deliveryType:z.string().trim().min(1).max(160),loadingPlace:z.string().trim().max(160).default(''),deliveryTime:z.string().trim().max(250).default(''),notes:z.string().trim().max(3000).default(''),foreignPaymentTerms:foreignTermsSchema,
 items:z.array(z.object({productId:z.number().int().positive(),photoId:z.number().int().positive().nullable().optional(),description:z.string().trim().min(1).max(500),quantity:z.number().finite().positive().max(1e9).nullable(),unitPrice:z.number().finite().positive().max(1e11)})).min(1).max(100)});
export type QuotePayload=z.infer<typeof schema>;
function readable(req:Request,q:{owner_id:number;order_kind:string;is_foreign?:number}){return req.user.responsibilityScope!=='SPARE_PART'||q.order_kind==='SPARE_PART';}
function writable(req:Request,q:{owner_id:number;order_kind:string}){return ['ADMIN','SALES'].includes(req.user.role)&&(req.user.role==='ADMIN'||q.owner_id===req.user.id)&&readable(req,q);}
export function quoteSource(req:Request,id:number,revision:number,customerId:number){
 const q=db.prepare('SELECT * FROM quotes WHERE id=? AND company=current_company()').get(id) as {owner_id:number;order_kind:string;converted_sale_id:number|null;customer_id:number;status:string}|undefined;
 if(!q||!writable(req,q))throw new Error('Teklif bulunamadı veya siparişe dönüştürme yetkiniz yok.');
 if(q.status==='REJECTED')throw new Error('Reddedilen teklifi dönüştürmeden önce müşteri kabulünü kaydedin.');
 if(q.converted_sale_id)throw new Error('Bu teklif zaten siparişe dönüştürüldü. İlgili siparişi açın.');
 if(q.customer_id!==customerId)throw new Error('Teklifin alıcısı korunmalı. Farklı alıcı için yeni teklif hazırlayın.');
 const snapshot=db.prepare('SELECT payload_json FROM quote_revisions WHERE quote_id=? AND revision=?').get(id,revision) as {payload_json:string}|undefined;
 const state=db.prepare('SELECT status FROM quote_events WHERE quote_id=? AND revision=? ORDER BY id DESC LIMIT 1').get(id,revision);
 if(!snapshot||!state||!['SENT','WAITING','ACCEPTED'].includes(String(state.status)))throw new Error('Siparişe dönüştürmek için gönderilmiş ve reddedilmemiş bir teklif sürümü seçin.');
 const payload=JSON.parse(snapshot.payload_json) as QuotePayload;
 if(payload.validUntil<businessToday())throw new Error('Teklifin geçerlilik süresi doldu. Yeni revizyon hazırlayın.');
 return {quote:q,payload};
}
export function completeQuote(req:Request,id:number,revision:number,saleId:number,details?:{reason?:string;changes:QuoteOrderChange[]}){
 const changed=db.prepare("UPDATE quotes SET converted_sale_id=?,status='CONVERTED' WHERE id=? AND converted_sale_id IS NULL AND company=current_company()").run(saleId,id);
 if(!changed.changes)throw new Error('Teklif daha önce siparişe dönüştürülmüş.');
 db.prepare("INSERT INTO quote_events(quote_id,revision,status,actor_id,note) VALUES (?,?,'CONVERTED',?,?)").run(id,revision,req.user.id,('Sipariş: '+saleId+(details?.reason?' · '+details.reason:'')).slice(0,1000));
 const linkedFiles=db.prepare("SELECT f.id FROM export_files f JOIN sales s ON s.id=? WHERE f.company=current_company() AND f.quote_id=? AND f.quote_revision=? AND f.customer_id=s.customer_id AND f.currency=s.currency AND (f.owner_id=? OR ?='ADMIN')").all(saleId,id,revision,req.user.id,req.user.role);
 for(const file of linkedFiles){const added=db.prepare('INSERT OR IGNORE INTO export_file_sales(file_id,sale_id) VALUES (?,?)').run(file.id,saleId);if(added.changes)audit(req.user.id,'EXPORT_ORDER_LINKED_FROM_QUOTE','export_file',Number(file.id),null,{saleId,quoteId:id,revision,company:currentCompany()},req.ip,req.correlationId);}
 audit(req.user.id,'QUOTE_CONVERTED','quote',id,null,{company:currentCompany(),revision,saleId,...details},req.ip,req.correlationId);
 audit(req.user.id,'SALE_FROM_QUOTE','sale',saleId,null,{quoteId:id,revision,...details},req.ip,req.correlationId);
}
export function registerQuotes(app:Express){
 app.get('/api/quotes',(req,res)=>listQuotes(req,res,readable,writable));
 app.get('/api/quotes/:id',(req,res)=>{
  const q=db.prepare('SELECT q.*,c.is_test,c.is_foreign FROM quotes q JOIN customers c ON c.id=q.customer_id WHERE q.id=? AND q.company=current_company()').get(Number(req.params.id));
  if(!q||q.is_test||!q.is_foreign||!readable(req,q as never))return res.status(404).json({message:'Teklif bulunamadı.'});
  const revision=Number(req.query.revision||q.current_revision);if(!Number.isSafeInteger(revision))return res.status(400).json({message:'Teklif sürümü geçersiz.'});
  const r=db.prepare('SELECT * FROM quote_revisions WHERE quote_id=? AND revision=?').get(q.id,revision);if(!r)return res.status(404).json({message:'Teklif sürümü bulunamadı.'});
  res.json({quote:{...q,canEdit:writable(req,q as never)},revision,payload:JSON.parse(String(r.payload_json)),revisions:db.prepare('SELECT revision,created_at createdAt,u.name createdBy FROM quote_revisions r JOIN users u ON u.id=r.created_by WHERE quote_id=? ORDER BY revision DESC').all(q.id),events:db.prepare('SELECT e.*,u.name actor FROM quote_events e JOIN users u ON u.id=e.actor_id WHERE quote_id=? ORDER BY e.id DESC').all(q.id)});
 });
 const save=(req:Request,res:import('express').Response)=>{
  if(!['ADMIN','SALES'].includes(req.user.role))return res.status(403).json({message:'Teklif hazırlama yetkiniz yok.'});
  const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({message:'Teklif alanlarını, ödeme koşulunu ve ürünleri kontrol edin.',details:parsed.error.flatten()});
  const input=parsed.data,id=Number(req.params.id||0),expected=Number(req.body.expectedRevision||0);
  const requestId=req.header('Idempotency-Key');
  if(requestId&&!z.string().uuid().safeParse(requestId).success)return res.status(400).json({message:'İşlem anahtarı geçersiz.'});
  const requestKey=requestId?`${currentCompany()}:quote:${id}:${requestId}`:null;
  const requestHash=createHash('sha256').update(JSON.stringify({input,id,expected})).digest('hex');
  if(requestKey){const saved=db.prepare('SELECT actor_id,payload_hash,response_json FROM mutation_requests WHERE request_key=?').get(requestKey);if(saved){if(saved.actor_id!==req.user.id||saved.payload_hash!==requestHash)return res.status(409).json({message:'Bu kayıt isteği daha önce farklı bilgilerle tamamlanmış. Teklif listesini kontrol edin.'});return res.status(201).json(JSON.parse(String(saved.response_json)));}}

  if(input.validUntil<businessToday())return res.status(400).json({message:'Geçerlilik tarihi geçmiş olamaz.'});
  if(input.currency==='TRY'&&input.exchangeRate!==1)return res.status(400).json({message:'TL kuru 1 olmalı.'});
  if(new Set(input.items.map(i=>i.productId)).size!==input.items.length)return res.status(400).json({message:'Aynı ürünü tek satırda kullanın.'});
  const buyer=db.prepare('SELECT id,name,code,address,city,country,tax_number taxNumber,email,phone FROM customers WHERE id=? AND active=1 AND is_test=0 AND is_foreign=1').get(input.customerId);if(!buyer)return res.status(400).json({message:'Aktif bir yurt dışı alıcı seçin.'});
  if(req.user.responsibilityScope==='SPARE_PART'&&input.orderKind!=='SPARE_PART')return res.status(403).json({message:'Yalnızca yedek parça teklifi hazırlayabilirsiniz.'});
  try{
   const oldPhotoSnapshot=id?db.prepare("SELECT r.payload_json FROM quote_revisions r JOIN quotes q ON q.id=r.quote_id WHERE q.id=? AND q.company=current_company() AND r.revision=q.current_revision AND (q.owner_id=? OR ?='ADMIN')").get(id,req.user.id,req.user.role):null;
   const priorItems=oldPhotoSnapshot?(JSON.parse(String(oldPhotoSnapshot.payload_json)) as {items:{productId:number;photos?:import('../src/exportTypes.ts').ProductPhoto[]}[]}).items:[];
   const items=input.items.map(i=>{const p=db.prepare('SELECT id,code,name,unit,manufacturer_model model,part_category partCategory FROM products WHERE id=? AND active=1').get(i.productId);if(!p||(input.orderKind==='MACHINE')!==(p.partCategory==='MACHINE'))throw new Error('Ürün veya sipariş türü geçersiz.');const available=photosOf(i.productId);let photos=available;
 if(i.photoId===null)photos=[];
 else if(i.photoId!==undefined){const chosen=available.find(photo=>photo.id===i.photoId)||priorItems.find(item=>item.productId===i.productId)?.photos?.find(photo=>photo.id===i.photoId);if(!chosen)throw new Error('Seçilen görsel bu ürünün aktif görsellerinde yok. Görsel seçimini yenileyin.');photos=[chosen];}
 return {...p,...i,technical:technicalOf(i.productId),photos};});
   const amount=items.reduce((sum,i)=>sum+(i.quantity===null?0:i.quantity*i.unitPrice),0);if(!Number.isFinite(amount)||amount>1e12||amount*input.exchangeRate>1e12)throw new Error('Teklif tutarı işlem sınırını aşıyor. Miktar, fiyat ve kuru kontrol edin.');
   const result=transaction(()=>{
    const old=id?db.prepare('SELECT * FROM quotes WHERE id=? AND company=current_company()').get(id):null;
    if(id&&(!old||!writable(req,old as never)))throw new Error('Teklif bulunamadı veya düzenleme yetkiniz yok.');
    if(old&&(old.converted_sale_id||old.current_revision!==expected))throw new Error('Teklif değişmiş veya siparişe dönüştürülmüş. Ekranı yenileyin.');
    if(old&&old.order_kind!==input.orderKind)throw new Error('Revizyonda teklif türü değiştirilemez. Yeni teklif hazırlayın.');
    if(old&&old.customer_id!==input.customerId)throw new Error('Revizyonda alıcı değiştirilemez. Yeni teklif hazırlayın.');
    const quoteId=id||Number(db.prepare('INSERT INTO quotes(company,customer_id,order_kind,owner_id) VALUES (current_company(),?,?,?)').run(input.customerId,input.orderKind,req.user.id).lastInsertRowid),revision=old?Number(old.current_revision)+1:1;
    const number=old?.number||`TKL-${currentCompany()}-${businessToday().slice(0,4)}-${String(quoteId).padStart(6,'0')}`;
    const firm=exportProfile().data;
    const issuer={name:companies[currentCompany()].name,legalName:firm.legalName||companies[currentCompany()].name,address:firm.address,tax:firm.tax,mersis:firm.mersis,registry:firm.registry,confirmed:firm.confirmed};
    const payload={...input,items,buyer,issuer,company:currentCompany(),quoteDate:businessToday(),preparedBy:req.user.name};
    db.prepare('INSERT INTO quote_revisions(quote_id,revision,payload_json,created_by) VALUES (?,?,?,?)').run(quoteId,revision,JSON.stringify(payload),req.user.id);
    db.prepare("UPDATE quotes SET number=?,current_revision=?,status='DRAFT',order_kind=? WHERE id=?").run(number,revision,input.orderKind,quoteId);
    db.prepare("INSERT INTO quote_events(quote_id,revision,status,actor_id) VALUES (?,?,'DRAFT',?)").run(quoteId,revision,req.user.id);
    audit(req.user.id,old?'QUOTE_REVISED':'QUOTE_CREATED','quote',quoteId,old,{company:currentCompany(),revision,payload},req.ip,req.correlationId);
    const response={id:quoteId,revision,number};
    if(requestKey)db.prepare('INSERT INTO mutation_requests(request_key,actor_id,payload_hash,response_json) VALUES (?,?,?,?)').run(requestKey,req.user.id,requestHash,JSON.stringify(response));
    return response;
   });res.status(201).json(result);
  }catch(e){res.status(409).json({message:e instanceof Error?e.message:'Teklif kaydedilemedi.'});}
 };
 app.post('/api/quotes',save);app.post('/api/quotes/:id/revisions',save);
 app.post('/api/quotes/:id/status',(req,res)=>{
  const p=z.object({status:z.enum(['SENT','WAITING','ACCEPTED','REJECTED']),expectedRevision:z.number().int().positive(),expectedStatus:z.enum(['DRAFT','SENT','WAITING','ACCEPTED','REJECTED','EXPIRED']).optional(),note:z.string().trim().max(1000).default('')}).safeParse(req.body);
  if(!p.success)return res.status(400).json({message:'Teklif durumunu kontrol edin.'});
  const q=db.prepare('SELECT * FROM quotes WHERE id=? AND company=current_company()').get(Number(req.params.id));if(!q||!writable(req,q as never))return res.status(403).json({message:'Bu teklif için işlem yetkiniz yok.'});
  if(q.converted_sale_id||q.current_revision!==p.data.expectedRevision)return res.status(409).json({message:'Teklif değişmiş veya siparişe dönüştürülmüş.'});
  if(p.data.expectedStatus&&p.data.expectedStatus!==q.status)return res.status(409).json({message:'Teklifin durumu başka bir işlemde değişti. Sayfayı yenileyin.'});
  if(p.data.status===q.status)return res.json({message:'Teklif zaten bu durumda.'});
  if(p.data.status!=='SENT'&&q.status==='DRAFT')return res.status(409).json({message:'Önce gönderilen sürümü işaretleyin.'});
  transaction(()=>{db.prepare('UPDATE quotes SET status=? WHERE id=?').run(p.data.status,q.id);db.prepare('INSERT INTO quote_events(quote_id,revision,status,actor_id,note) VALUES (?,?,?,?,?)').run(q.id,q.current_revision,p.data.status,req.user.id,p.data.note);audit(req.user.id,'QUOTE_STATUS_CHANGED','quote',Number(q.id),{status:q.status},{...p.data,company:currentCompany()},req.ip,req.correlationId);});
  res.json({message:'Teklif durumu kaydedildi. Bu işlem e-posta göndermez.'});
 });
}

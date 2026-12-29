import {marketAccessOf,type MarketAccess} from '../src/marketAccess.ts';
import {companySql} from './companyContext.ts';
import type {Request,Response,NextFunction} from 'express';
import {db} from './database.ts';
export type ResponsibilityScope='ALL'|'FOREIGN'|'SPARE_PART';
type ScopedUser={marketAccess?:MarketAccess;id:number;responsibilityScope?:ResponsibilityScope};
export const isResponsible=(user:ScopedUser)=>!!user.responsibilityScope&&user.responsibilityScope!=='ALL';
export function responsibleCustomerSql(user:ScopedUser={id:0},alias='c'){
 if(marketAccessOf(user)==='DOMESTIC')return `${alias}.is_foreign=0`+(user.responsibilityScope==='SPARE_PART'?` AND (NOT EXISTS(SELECT 1 FROM customer_tags rt WHERE rt.customer_id=${alias}.id AND rt.tag='SUPPLIER') OR EXISTS(SELECT 1 FROM customer_tags rt WHERE rt.customer_id=${alias}.id AND rt.tag IN ('CUSTOMER','DEALER')))`:'');
 if(marketAccessOf(user)==='FOREIGN'&&user.responsibilityScope!=='FOREIGN')return `${alias}.is_foreign=1`;
 if(user.responsibilityScope==='FOREIGN')return `${alias}.is_foreign=1 AND (NOT EXISTS(SELECT 1 FROM customer_tags rt WHERE rt.customer_id=${alias}.id AND rt.tag='SUPPLIER') OR EXISTS(SELECT 1 FROM customer_tags rt WHERE rt.customer_id=${alias}.id AND rt.tag IN ('CUSTOMER','DEALER')))`;
 if(user.responsibilityScope==='SPARE_PART')return `(NOT EXISTS(SELECT 1 FROM customer_tags rt WHERE rt.customer_id=${alias}.id AND rt.tag='SUPPLIER') OR EXISTS(SELECT 1 FROM customer_tags rt WHERE rt.customer_id=${alias}.id AND rt.tag IN ('CUSTOMER','DEALER')))`;
 return '1=1';
}
export function responsibleSaleSql(user:ScopedUser={id:0},alias='s'){
 return `(${companySql(alias)}) AND (${marketAccessOf(user)==='ALL'?'1=1':`EXISTS(SELECT 1 FROM customers mc WHERE mc.id=${alias}.customer_id AND mc.is_foreign=${marketAccessOf(user)==='FOREIGN'?1:0})`}) AND (`+(user.responsibilityScope==='SPARE_PART'?`${alias}.order_kind='SPARE_PART'`:user.responsibilityScope==='FOREIGN'?`EXISTS(SELECT 1 FROM customers rc WHERE rc.id=${alias}.customer_id AND rc.is_foreign=1)`:'1=1')+')';
}
export function canManageLinkedSale(user:ScopedUser,saleId:unknown):boolean {
 if(!isResponsible(user)||saleId==null)return true;
 return !!db.prepare(`SELECT s.id FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=? AND COALESCE(s.responsible_user_id,s.created_by)=? AND ${responsibleSaleSql(user)} AND ${responsibleCustomerSql(user)}`).get(Number(saleId),user.id);
}
/** Shared financial history stays visible without offering links to inaccessible records. */
export function permittedRecordTarget(user:ScopedUser,target:string|null):string|null {
 if(!target||(!isResponsible(user)&&marketAccessOf(user)==='ALL'))return target;
 const url=new URL(target,'http://local');
 const sale=url.pathname.match(/^\/(?:satislar|onaylar\/siparis)\/(\d+)(?:\/|$)/);
 if(sale)return db.prepare(`SELECT s.id FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.id=? AND ${responsibleSaleSql(user)} AND ${responsibleCustomerSql(user)}`).get(Number(sale[1]))?target:null;
 const key=Number(url.searchParams.get('kayit'));
 if(key&&url.pathname==='/sevkiyatlar')return db.prepare(`SELECT sh.id FROM shipments sh JOIN sales s ON s.id=sh.sale_id JOIN customers c ON c.id=sh.customer_id WHERE sh.id=? AND ${responsibleSaleSql(user)} AND ${responsibleCustomerSql(user)}`).get(key)?target:null;
 if(key&&url.pathname==='/kiymetli-evrak')return db.prepare(`SELECT n.id FROM negotiable_instruments n JOIN customers c ON c.id=n.customer_id LEFT JOIN sales s ON s.id=n.sale_id WHERE n.id=? AND ${responsibleCustomerSql(user)} AND (n.sale_id IS NULL OR (${responsibleSaleSql(user)}))`).get(key)?target:null;
 return target;
}
export function responsibleOperation(req:Request){
 if(!isResponsible(req.user))return false;
 const path=req.path.replace(/^\/api/,'');
 if(req.method==='GET')return !/^\/(admin|audit-logs|delegations|approvals)/.test(path);
 return /^\/export-(?:settings|files(?:\/\d+(?:\/(?:documents|orders))?)?|documents\/\d+\/(?:revisions|issue|cancel))$/.test(path)||/^\/products\/\d+\/(?:technical|photos(?:\/\d+)?)$/.test(path)||/^\/quotes(?:\/\d+(?:\/(?:revisions|status))?)?$/.test(path)||/^\/customers\/\d+\/(opening-balance|advance-balance|note|reconciliations|agro-source)$/.test(path)||
  /^\/sales(?:\/\d+(?:\/(submit|amendments|returns|responsibility|document-details|foreign-payment-dates|foreign-collection-expectations))?|\/person-buyer)?$/.test(path)||
  /^\/shipments(?:\/\d+\/(status|details))?$/.test(path)||
  /^\/receipts(?:\/\d+(?:\/reverse)?|\/check-advances)?$/.test(path)||
  (/^\/instruments\/\d+\/movements$/.test(path)&&['IN_PORTFOLIO','COLLECTED'].includes(req.body?.status))||(/^\/instruments\/\d+$/.test(path)&&req.method==='PUT')||path==='/instruments/intake'||path==='/products/custom'||path==='/products/parts'||path==='/customers'||/^\/customers\/\d+$/.test(path)&&req.method==='PUT';
}
export function enforceResponsibility(req:Request,res:Response,next:NextFunction){
 if(!isResponsible(req.user))return next();
 const scope=req.user.responsibilityScope,path=req.path.replace(/^\/api/,'');
 const reject=()=>res.status(403).json({message:'Bu kayıt veya işlem sorumluluk alanınız dışında.'});
 if(/^\/(admin|audit-logs|delegations|approvals)/.test(path)||path.includes('purchasing-sync')||/\/test-status$/.test(path)||path.startsWith('/reports/doubtful')&&(req.method!=='GET'||scope==='SPARE_PART'))return reject();
 if(req.method!=='GET'&&!responsibleOperation(req)&&!path.startsWith('/auth/')&&!path.startsWith('/notifications/'))return reject();
 if(req.method==='GET'){
  const query={...req.query};
  if(scope==='FOREIGN'){if(query.market==='DOMESTIC')return reject();query.market='FOREIGN';}
  if(scope==='SPARE_PART'){if(query.orderKind==='MACHINE'||path==='/reports/machine-orders')return reject();query.orderKind='SPARE_PART';}
  Object.defineProperty(req,'query',{value:query,configurable:true});
 }
 const customerIds=new Set<number>(),saleIds=new Set<number>();
 const add=(set:Set<number>,value:unknown)=>{if(value!==undefined&&value!==null&&value!=='')set.add(Number(value));};
 const customerMatch=path.match(/^\/customers\/(\d+)(?:\/|$)/);if(customerMatch)add(customerIds,customerMatch[1]);
 const saleMatch=path.match(/^\/sales\/(\d+)(?:\/|$)/);if(saleMatch)add(saleIds,saleMatch[1]);
 for(const input of [req.query,req.body||{}]){add(customerIds,input.customerId);add(saleIds,input.saleId);if(input.paymentScheduleId){const row=db.prepare('SELECT sale_id FROM payment_schedules WHERE id=?').get(Number(input.paymentScheduleId));if(row)add(saleIds,row.sale_id);}}
 const shipmentMatch=path.match(/^\/shipments\/(\d+)(?:\/|$)/);if(shipmentMatch){const row=db.prepare('SELECT sale_id FROM shipments WHERE id=?').get(Number(shipmentMatch[1]));if(row)add(saleIds,row.sale_id);}
 const receiptMatch=path.match(/^\/receipts\/(\d+)(?:\/|$)/);if(receiptMatch){const row=db.prepare('SELECT customer_id,sale_id FROM receipts WHERE id=?').get(Number(receiptMatch[1]));if(row){add(customerIds,row.customer_id);add(saleIds,row.sale_id);}}
 const instrumentMatch=path.match(/^\/instruments\/(\d+)(?:\/|$)/);if(instrumentMatch){const row=db.prepare('SELECT customer_id,sale_id FROM negotiable_instruments WHERE id=?').get(Number(instrumentMatch[1]));if(row){add(customerIds,row.customer_id);add(saleIds,row.sale_id);}}
 for(const id of saleIds){if(!Number.isSafeInteger(id)||id<=0)return reject();const row=db.prepare(`SELECT s.id,s.customer_id,s.created_by,COALESCE(s.responsible_user_id,s.created_by) owner FROM sales s WHERE s.id=? AND ${responsibleSaleSql(req.user)}`).get(id);if(!row)return reject();add(customerIds,row.customer_id);if(req.method!=='GET'&&Number(row.owner)!==req.user.id)return res.status(403).json({message:'Siparişin ödeme ve içerik değişikliklerini atanmış sorumlusu yapabilir.'});}
 for(const id of customerIds)if(!Number.isSafeInteger(id)||id<=0||!db.prepare(`SELECT c.id FROM customers c WHERE c.id=? AND ${responsibleCustomerSql(req.user)}`).get(id))return reject();
 if(req.method!=='GET'){
  if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({message:'İşlem bilgileri geçersiz.'});
  if(scope==='SPARE_PART'&&(/^\/sales(?:\/\d+)?$/.test(path)||path==='/products/custom')&&!req.body.orderKind)req.body.orderKind='SPARE_PART';
  if(scope==='SPARE_PART'&&req.body?.orderKind&&req.body.orderKind!=='SPARE_PART')return reject();
  if(req.body?.isTest)return reject();
  if(path==='/customers'&&scope==='FOREIGN')req.body.isForeign=true;
  if(customerMatch&&req.method==='PUT'&&req.body?.isTest!==undefined){const row=db.prepare('SELECT is_test FROM customers WHERE id=?').get(Number(customerMatch[1]));if(row&&Boolean(row.is_test)!==req.body.isTest)return reject();}
  if(customerMatch&&req.method==='PUT'&&req.body?.isForeign!==undefined){const row=db.prepare('SELECT is_foreign FROM customers WHERE id=?').get(Number(customerMatch[1]));if(row&&Boolean(row.is_foreign)!==req.body.isForeign)return reject();}
  if(Array.isArray(req.body?.tags)){const wasSupplier=customerMatch&&!!db.prepare("SELECT 1 FROM customer_tags WHERE customer_id=? AND tag='SUPPLIER'").get(Number(customerMatch[1]));const willSupplier=req.body.tags.includes('SUPPLIER');if(Boolean(wasSupplier)!==willSupplier||(willSupplier&&!req.body.tags.some((tag:string)=>['CUSTOMER','DEALER'].includes(tag))))return reject();}
 }
 next();
}

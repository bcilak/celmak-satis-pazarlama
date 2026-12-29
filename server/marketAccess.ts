import type {RequestHandler} from 'express';
import {db} from './database.ts';
import {marketAccessOf,type MarketAccess} from '../src/marketAccess.ts';
export function marketCustomerSql(market:MarketAccess,alias='c'){return market==='ALL'?'1=1':`${alias}.is_foreign=${market==='FOREIGN'?1:0}`}
/** Scope every direct record, associated ID and collection request, including ADMIN accounts. */
export const enforceMarketAccess:RequestHandler=(req,res,next)=>{
 const market=marketAccessOf(req.user);if(market==='ALL')return next();
 const path=req.path.replace(/^\/api/,'');const deny=()=>res.status(403).json({message:'Bu kayıt veya ekran cari bölgesi yetkinizin dışında.'});
 if(/^\/(?:admin|audit-logs|delegations)(?:\/|$)/.test(path)||path.includes('purchasing-sync'))return deny();
 if(market==='DOMESTIC'&&path.startsWith('/customers/foreign-catalog'))return deny();
 if(market==='DOMESTIC'&&/^\/products\/\d+\/(?:technical|photos)(?:\/|$)/.test(path))return deny();
 if(market==='DOMESTIC'&&(/^\/(?:quotes|export-files|export-documents|export-settings)(?:\/|$)/.test(path)||path==='/reports/foreign-payments'))return deny();
 if(req.query.market&&req.query.market!=='ALL'&&req.query.market!==market)return deny();
 if(market==='DOMESTIC'&&req.query.company==='CELPA'&&!/^\/(?:session|auth|notifications|configuration|approval-assignees)(?:\/|$)/.test(path))return deny();
 Object.defineProperty(req,'query',{value:{...req.query,market},configurable:true});
 const ids=new Set<number>();const add=(value:unknown)=>{if(value!==undefined&&value!==null&&value!==''){const n=Number(value);if(Number.isSafeInteger(n)&&n>0)ids.add(n)}};
 const customer=(table:string,id:unknown,column='customer_id')=>{if(id){const row=db.prepare(`SELECT ${column} customer_id FROM ${table} WHERE id=?`).get(Number(id));if(row)add(row.customer_id)}};
 const sale=(id:unknown)=>customer('sales',id);
 const shipment=(id:unknown)=>customer('shipments',id);
 const approval=(id:unknown)=>{const a=db.prepare("SELECT entity_id FROM approvals WHERE id=? AND entity_type='SALE'").get(Number(id));if(a)sale(a.entity_id)};
 const doc=(id:unknown)=>{const d=db.prepare('SELECT file_id FROM export_documents WHERE id=?').get(Number(id));if(d)customer('export_files',d.file_id)};
 const direct=path.match(/^\/(customers|sales|shipments|receipts|instruments|approvals|quotes|export-files|export-documents)\/(\d+)(?:\/|$)/);
 const informational=path.match(/^\/reports\/doubtful\/(\d+)(?:\/|$)/);if(informational){const r=db.prepare('SELECT market FROM doubtful_receivables WHERE id=?').get(Number(informational[1]));if(r&&r.market!==market)return deny();}
 const productMatch=path.match(/^\/products\/(\d+)(?:\/|$)/);if(market==='DOMESTIC'&&productMatch&&db.prepare('SELECT export_config_only FROM products WHERE id=?').get(Number(productMatch[1]))?.export_config_only)return deny();
 if(direct){const [,kind,id]=direct;if(kind==='customers')add(id);else if(kind==='sales')sale(id);else if(kind==='shipments')shipment(id);else if(kind==='approvals')approval(id);else if(kind==='export-documents')doc(id);else customer(({receipts:'receipts',instruments:'negotiable_instruments',quotes:'quotes','export-files':'export_files'} as Record<string,string>)[kind],id);}
 const inputs:Record<string,unknown>[]=[];const queue:unknown[]=[req.query,req.body||{}];
 while(queue.length){const value=queue.pop();if(Array.isArray(value))queue.push(...value);else if(value&&typeof value==='object'){inputs.push(value as Record<string,unknown>);queue.push(...Object.values(value).filter(v=>v&&typeof v==='object'));}if(inputs.length>2000)return res.status(400).json({message:'İşlem çok fazla iç içe kayıt içeriyor.'});}
 for(const input of inputs){
  if(req.method!=='GET'&&input.isForeign!==undefined&&Boolean(input.isForeign)!==(market==='FOREIGN'))return deny();
  if(path.startsWith('/customers')&&(input.customerCode||input.code)){const c=db.prepare('SELECT id FROM customers WHERE code=?').get(String(input.customerCode||input.code));if(c)add(c.id);}
  for(const k of ['customerId','counterpartyCustomerId','supplierId'])add(input[k]);
  sale(input.saleId);shipment(input.shipmentId);if(input.quoteId)customer('quotes',input.quoteId);
  for(const id of Array.isArray(input.saleIds)?input.saleIds:[])sale(id);
  for(const id of Array.isArray(input.shipmentIds)?input.shipmentIds:[])shipment(id);
  if(input.paymentScheduleId){const r=db.prepare('SELECT sale_id FROM payment_schedules WHERE id=?').get(Number(input.paymentScheduleId));if(r)sale(r.sale_id)}
  if(input.instrumentId)customer('negotiable_instruments',input.instrumentId);
  if(input.sourceType==='SALE')sale(input.sourceId);if(input.sourceType==='SHIPMENT')shipment(input.sourceId);
  for(const item of Array.isArray(input.items)?input.items:[]){if(item.saleItemId){const r=db.prepare('SELECT sale_id FROM sale_items WHERE id=?').get(Number(item.saleItemId));if(r)sale(r.sale_id)}}
 }
 for(const id of ids){const c=db.prepare('SELECT is_foreign FROM customers WHERE id=?').get(id);if(c&&Boolean(c.is_foreign)!==(market==='FOREIGN'))return deny();}
 if(req.method!=='GET'&&req.method!=='HEAD'){
  if(req.body?.isForeign!==undefined&&Boolean(req.body.isForeign)!==(market==='FOREIGN'))return deny();
  if(path==='/customers')req.body.isForeign=market==='FOREIGN';
  if(req.body?.market&&req.body.market!=='ALL'&&req.body.market!==market)return deny();
 }
 next();
};
export function marketNotificationSql(market:MarketAccess,alias='n'){
 if(market==='ALL')return '1=1';
 return `NOT EXISTS(SELECT 1 FROM sales s JOIN customers c ON c.id=s.customer_id WHERE NOT (${marketCustomerSql(market)}) AND (EXISTS(SELECT 1 FROM approvals a WHERE a.id=${alias}.approval_id AND a.entity_type='SALE' AND a.entity_id=s.id) OR ${alias}.link='/satislar/'||s.id OR ${alias}.link LIKE '/satislar/'||s.id||'?%' OR ${alias}.link LIKE '/satislar/'||s.id||'/%' OR ${alias}.link='/onaylar/siparis/'||s.id OR ${alias}.link LIKE '/onaylar/siparis/'||s.id||'?%' OR instr(${alias}.message,s.number)>0 OR instr(${alias}.title,s.number)>0)) AND NOT EXISTS(SELECT 1 FROM customers c WHERE NOT (${marketCustomerSql(market)}) AND (${alias}.link='/musteriler/'||c.id OR ${alias}.link LIKE '/musteriler/'||c.id||'?%' OR ${alias}.link LIKE '/musteriler/'||c.id||'/%'))`;
}

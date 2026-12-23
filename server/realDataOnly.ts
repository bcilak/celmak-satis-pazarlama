import type {RequestHandler} from 'express';
import type {DatabaseSync} from 'node:sqlite';

export function visibleNotificationSql(alias='n'){
 if(process.env.CELMAK_IN_PROCESS_TEST==='true')return '1=1';
 return `NOT EXISTS (SELECT 1 FROM sales s JOIN customers c ON c.id=s.customer_id WHERE c.is_test=1 AND (
 EXISTS(SELECT 1 FROM approvals a WHERE a.id=${alias}.approval_id AND a.entity_type='SALE' AND a.entity_id=s.id)
 OR ${alias}.link='/satislar/'||s.id OR ${alias}.link='/onaylar/siparis/'||s.id OR instr(${alias}.message,s.number)>0))
 AND NOT EXISTS(SELECT 1 FROM customers c WHERE c.is_test=1 AND (${alias}.link='/musteriler/'||c.id OR ${alias}.link LIKE '/musteriler/'||c.id||'?%'))`;
}

/** Keep archived test records intact, but inaccessible in the operational app. */
export function realDataOnly(db:DatabaseSync):RequestHandler {
 return (req,res,next)=>{
  Object.defineProperty(req,'query',{value:{...req.query,scope:'REAL'},configurable:true});
  if(req.path.endsWith('/test-status')||req.body?.isTest===true)return res.status(410).json({message:'Bu işlem artık kullanılamıyor.'});
  const ids=new Set<number>();
  const add=(value:unknown)=>{if(value!==undefined&&value!==null&&value!=='')ids.add(Number(value));};
  const sale=(value:unknown)=>{const row=db.prepare('SELECT customer_id FROM sales WHERE id=?').get(Number(value));if(row)add(row.customer_id);};
  const match=req.path.match(/^\/(customers|sales|shipments|receipts|instruments|approvals)\/(\d+)(?:\/|$)/);
  if(match){
   const id=Number(match[2]);
   if(match[1]==='customers')add(id);
   else if(match[1]==='sales')sale(id);
   else if(match[1]==='approvals'){const row=db.prepare("SELECT entity_id FROM approvals WHERE id=? AND entity_type='SALE'").get(id);if(row)sale(row.entity_id);}
   else {const table={shipments:'shipments',receipts:'receipts',instruments:'negotiable_instruments'}[match[1]];
    if(table){const row=db.prepare(`SELECT customer_id FROM ${table} WHERE id=?`).get(id);if(row)add(row.customer_id);}}
  }
  for(const input of [req.query,req.body||{}]){
   add(input.customerId);add(input.counterpartyCustomerId);
   if(input.saleId)sale(input.saleId);
   if(input.sourceType==='SALE'&&input.sourceId)sale(input.sourceId);
   if(input.sourceType==='SHIPMENT'&&input.sourceId){const row=db.prepare('SELECT customer_id FROM shipments WHERE id=?').get(Number(input.sourceId));if(row)add(row.customer_id);}
   if(input.paymentScheduleId){const row=db.prepare('SELECT sale_id FROM payment_schedules WHERE id=?').get(Number(input.paymentScheduleId));if(row)sale(row.sale_id);}
  }
  for(const id of ids)if(Number.isSafeInteger(id)&&db.prepare('SELECT id FROM customers WHERE id=? AND is_test=1').get(id))return res.status(404).json({message:'Kayıt bulunamadı.'});
  next();
 };
}

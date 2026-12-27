import type {Request,Response,NextFunction} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import {companyContext,type Company} from './companyContext.ts';
export function companyMiddleware(db:DatabaseSync){return (req:Request,res:Response,next:NextFunction)=>{
 const path=req.path.replace(/^\/api/,'');
 const query=req.query.company,body=req.body?.issuerCompany??(/^\/(?:sales|quotes)(?:\/\d+(?:\/revisions)?)?$/.test(path)?req.body?.company:undefined);
 if([query,body].some(x=>x!==undefined&&!['CELMAK','CELPA'].includes(String(x))))return res.status(400).json({message:'Geçerli şirket seçin: ÇELMAK veya ÇELPA.'});
 if(query&&body&&query!==body)return res.status(409).json({message:'Ekrandaki şirket ile işlem şirketi farklı. Kaydetmeden önce kontrol edin.'});
 const companies=new Set<string>();
 const add=(table:string,id:unknown)=>{if(id){const row=db.prepare(`SELECT company FROM ${table} WHERE id=?`).get(Number(id));if(row)companies.add(String(row.company));}};
 const direct=path.match(/^\/(sales|receipts|instruments|shipments|quotes|export-files|export-documents)\/(\d+)(?:\/|$)/);
 if(direct)add(({sales:'sales',receipts:'receipts',instruments:'negotiable_instruments',shipments:'shipments',quotes:'quotes','export-files':'export_files','export-documents':'export_documents'} as Record<string,string>)[direct[1]],direct[2]);
 if(req.body?.saleId)add('sales',req.body.saleId);
 if(req.body?.quoteId)add('quotes',req.body.quoteId);
 if(req.body?.paymentScheduleId){const row=db.prepare('SELECT sale_id FROM payment_schedules WHERE id=?').get(Number(req.body.paymentScheduleId));if(row)add('sales',row.sale_id);}
 if(req.body?.instrumentId)add('negotiable_instruments',req.body.instrumentId);
 if(req.body?.sourceId&&req.body?.sourceType==='SALE')add('sales',req.body.sourceId);
 if(req.body?.sourceId&&req.body?.sourceType==='SHIPMENT')add('shipments',req.body.sourceId);
 const approval=path.match(/^\/approvals\/(\d+)(?:\/|$)/);if(approval){const a=db.prepare('SELECT entity_id FROM approvals WHERE id=?').get(Number(approval[1]));if(a)add('sales',a.entity_id);}

 if(companies.size>1)return res.status(409).json({message:'Farklı şirketlerin kayıtları aynı işlemde kullanılamaz.'});
 const linked=[...companies][0];
 if(linked&&(query||body)&&(query||body)!==linked)return res.status(409).json({message:'İşlem başka şirkete ait. İlgili şirketi seçin.'});
 const company=(linked||query||body||'CELMAK') as Company;
 if(req.method!=='GET'&&company==='CELPA'){
  const match=path.match(/^\/customers\/(\d+)\/(?:opening-balance|advance-balance|reconciliations)$/);
  const customerId=Number(match?.[1]||req.body?.customerId||0);
  if(customerId&&db.prepare('SELECT is_foreign FROM customers WHERE id=?').get(customerId)?.is_foreign===0)return res.status(400).json({message:'ÇELPA işlemleri yurt dışı cariler için kullanılabilir. Yurt içi kayıtlar ÇELMAK hesabındadır.'});
 }
 companyContext.run(company,next);
};}

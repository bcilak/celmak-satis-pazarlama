import type {DatabaseSync} from 'node:sqlite';

/** Order credit uses linked ledger movements, not unrelated payments on a shared customer. */
export function saleFinancialSummary(db:DatabaseSync,saleId:number){
 const sale=db.prepare('SELECT customer_id,status,advance_amount,exchange_rate FROM sales WHERE id=?').get(saleId);
 if(!sale)return null;
 const row=db.prepare(`WITH linked AS (
  SELECT at.debit,at.credit,at.source_type,
  CASE
   WHEN at.source_type IN ('RECEIPT','RECEIPT_REVERSAL') THEN 1-COALESCE((SELECT r.account_amount/NULLIF(r.amount,0) FROM receipts r WHERE r.id=at.source_id),0)
   WHEN at.source_type IN ('INSTRUMENT_RECEIVED','FX_INSTRUMENT','LEGACY_INSTRUMENT','INSTRUMENT_ENDORSE','INSTRUMENT_ENDORSE_REVERSAL') THEN 1-COALESCE((SELECT ps.account_amount/NULLIF(ps.amount,0) FROM negotiable_instruments n JOIN payment_schedules ps ON ps.id=n.payment_schedule_id WHERE n.id=at.source_id),0)
   WHEN at.source_type='INSTRUMENT_MOVEMENT' THEN 1-COALESCE((SELECT ps.account_amount/NULLIF(ps.amount,0) FROM instrument_movements im JOIN negotiable_instruments n ON n.id=im.instrument_id JOIN payment_schedules ps ON ps.id=n.payment_schedule_id WHERE im.id=at.source_id),0)
   ELSE 1 END order_share,
  CASE
   WHEN at.source_type IN ('SALE','DOWN_PAYMENT','CASH_SALE','CARD_SALE') THEN at.source_id
   WHEN at.source_type IN ('RECEIPT','RECEIPT_REVERSAL') THEN (SELECT COALESCE(r.sale_id,ps.sale_id,n.sale_id) FROM receipts r LEFT JOIN payment_schedules ps ON ps.id=r.payment_schedule_id LEFT JOIN negotiable_instruments n ON n.number=r.reference AND r.method IN ('CHECK','PROMISSORY_NOTE') WHERE r.id=at.source_id)
   WHEN at.source_type='SALE_RETURN' THEN (SELECT sale_id FROM sale_returns WHERE id=at.source_id)
   WHEN at.source_type='SALE_AMENDMENT' THEN (SELECT sale_id FROM sale_amendments WHERE id=at.source_id)
   WHEN at.source_type IN ('INSTRUMENT_RECEIVED','FX_INSTRUMENT','LEGACY_INSTRUMENT','INSTRUMENT_ENDORSE','INSTRUMENT_ENDORSE_REVERSAL') THEN (SELECT sale_id FROM negotiable_instruments WHERE id=at.source_id)
   WHEN at.source_type='INSTRUMENT_MOVEMENT' THEN (SELECT n.sale_id FROM instrument_movements im JOIN negotiable_instruments n ON n.id=im.instrument_id WHERE im.id=at.source_id)
  END sale_id
  FROM account_transactions at WHERE at.customer_id=?
 ) SELECT COUNT(CASE WHEN source_type='SALE' THEN 1 END) postings,COALESCE(SUM((debit-credit)*order_share),0) balance FROM linked WHERE sale_id=?`).get(sale.customer_id,saleId);
 const recorded=['APPROVED','COMPLETED'].includes(String(sale.status))&&Number(row?.postings)>0;
 const appliedTry=Number((Number(sale.advance_amount)*Number(sale.exchange_rate)).toFixed(2));
 const balanceTry=recorded?Number((Number(row?.balance)-appliedTry).toFixed(2)):null;
 return {recorded,balanceTry,outstandingTry:balanceTry===null?null:Math.max(0,balanceTry),creditTry:balanceTry===null?null:Math.max(0,-balanceTry)};
}

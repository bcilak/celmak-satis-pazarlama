import { normalizeSearch } from "../src/search.ts";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
export type ActivityFilters = {customerPredicate?:string;scope?:"REAL"|"TEST"|"ALL";market?:"ALL"|"DOMESTIC"|"FOREIGN";orderKind?:"ALL"|"MACHINE"|"SPARE_PART";customerId?:number;from?:string;to?:string;kind?:string;method?:string;search?:string;page:number};
export function accountActivity(db:DatabaseSync, filter:ActivityFilters, exportAll=false) {
  db.function("activity_search",{deterministic:true},value=>normalizeSearch(String(value??"")));
  const customerWhere="WHERE at.company=current_company()"+(filter.customerId ? " AND at.customer_id=?" : "");
  const params:SQLInputValue[]=filter.customerId ? [filter.customerId] : [];
  const ledger=`SELECT at.*, ROUND(SUM(at.debit-at.credit) OVER (PARTITION BY at.customer_id ORDER BY at.transaction_date,at.id),2) runningBalance FROM account_transactions at ${customerWhere}`;
  const cte=`WITH ledger AS (${ledger}), events AS (
    SELECT 'L-'||at.id eventId,at.transaction_date date,'ACCOUNT' kind,c.id customerId,c.code customerCode,c.name customerName,
      at.description description,at.transaction_type eventType,at.debit debit,at.credit credit,at.runningBalance runningBalance,
      COALESCE(r.method,ni.instrument_type,CASE WHEN at.transaction_type='CARD_RECEIPT' THEN 'CREDIT_CARD' WHEN at.transaction_type IN ('CASH_RECEIPT','DOWN_PAYMENT') THEN 'CASH' ELSE '' END) method,
      at.currency currency,at.foreign_amount originalAmount,at.exchange_rate exchangeRate,
      s.id saleId,s.number saleNumber,NULL shipmentId,NULL shipmentNumber,ni.id instrumentId,ni.number instrumentNumber,
      NULL quantity,NULL unit,NULL unitPrice,NULL shipmentValue,NULL shipmentTryValue,NULL status,u.name createdBy,u.email createdByEmail,c.is_foreign isForeign,c.country,s.order_kind orderKind
    FROM ledger at JOIN customers c ON c.id=at.customer_id
    LEFT JOIN receipts r ON at.source_type IN ('RECEIPT','RECEIPT_REVERSAL') AND r.id=at.source_id
    LEFT JOIN instrument_movements im ON at.source_type='INSTRUMENT_MOVEMENT' AND im.id=at.source_id
    LEFT JOIN negotiable_instruments ni ON ni.id=CASE WHEN at.source_type IN ('INSTRUMENT_RECEIVED','INSTRUMENT_ENDORSE','INSTRUMENT_ENDORSE_REVERSAL','LEGACY_INSTRUMENT') THEN at.source_id ELSE im.instrument_id END
    LEFT JOIN sale_returns sr ON at.source_type='SALE_RETURN' AND sr.id=at.source_id
    LEFT JOIN sale_amendments am ON at.source_type='SALE_AMENDMENT' AND am.id=at.source_id
    LEFT JOIN sales s ON s.id=CASE WHEN at.source_type IN ('SALE','DOWN_PAYMENT','CASH_SALE','CARD_SALE') THEN at.source_id ELSE COALESCE(r.sale_id,ni.sale_id,sr.sale_id,am.sale_id) END
    LEFT JOIN users u ON u.id=at.created_by
    UNION ALL
    SELECT 'S-'||shi.id,COALESCE(sh.actual_date,sh.planned_date),'SHIPMENT',c.id,c.code,c.name,
      p.name||' · '||p.code,'SHIPMENT',0,0,NULL,'',s.currency,0,s.exchange_rate,s.id,s.number,sh.id,sh.number,NULL,NULL,
      shi.quantity,p.unit,ROUND(si.line_total/si.quantity,4),
      CASE WHEN sh.status='DELIVERED' THEN ROUND(shi.quantity*si.line_total/si.quantity,2) END,
      CASE WHEN sh.status='DELIVERED' THEN ROUND(ROUND(shi.quantity*si.line_total/si.quantity,2)*s.exchange_rate,2) END,
      sh.status,u.name,u.email,c.is_foreign,c.country,s.order_kind
    FROM shipment_items shi JOIN shipments sh ON sh.id=shi.shipment_id JOIN sale_items si ON si.id=shi.sale_item_id
    JOIN sales s ON s.id=sh.sale_id JOIN customers c ON c.id=sh.customer_id JOIN products p ON p.id=shi.product_id LEFT JOIN users u ON u.id=sh.created_by
    WHERE sh.company=current_company() ${filter.customerId ? "AND sh.customer_id="+filter.customerId : ""}
    UNION ALL
    SELECT 'I-'||im.id,im.movement_date,'INSTRUMENT',c.id,c.code,c.name,
      COALESCE(im.note,'')||CASE WHEN im.counterparty IS NOT NULL THEN ' · '||im.counterparty ELSE '' END,'INSTRUMENT_STATUS',0,0,NULL,
      ni.instrument_type,ni.currency,ni.amount,ni.exchange_rate,s.id,s.number,NULL,NULL,ni.id,ni.number,NULL,NULL,NULL,NULL,NULL,im.to_status,u.name,u.email,c.is_foreign,c.country,s.order_kind
    FROM instrument_movements im JOIN negotiable_instruments ni ON ni.id=im.instrument_id JOIN customers c ON c.id=ni.customer_id
    LEFT JOIN sales s ON s.id=ni.sale_id LEFT JOIN users u ON u.id=im.created_by
    WHERE ni.company=current_company() ${filter.customerId ? "AND ni.customer_id="+filter.customerId : ""}
  )`;
  const scope=`(${filter.customerPredicate||'1=1'}) AND (${filter.scope === "ALL" ? "1=1" : `is_test=${filter.scope === "TEST" ? 1 : 0}`}) AND (${filter.market==="FOREIGN"?"is_foreign=1":filter.market==="DOMESTIC"?"is_foreign=0":"1=1"})`;
  const conditions:string[]=[`customerId IN (SELECT id FROM customers WHERE ${scope})`];
  if(filter.orderKind&&filter.orderKind!=="ALL"){conditions.push("orderKind=?");params.push(filter.orderKind);}
  if(filter.from){conditions.push('date>=?');params.push(filter.from);}
  if(filter.to){conditions.push('date<=?');params.push(filter.to);}
  if(filter.kind && filter.kind!=='ALL'){conditions.push('kind=?');params.push(filter.kind);}
  if(filter.method && filter.method!=='ALL'){conditions.push('method=?');params.push(filter.method);}
  if(filter.search){for(const word of normalizeSearch(filter.search).split(/\s+/).filter(Boolean)){
    conditions.push("activity_search(customerName||' '||customerCode||' '||COALESCE(country,'')||' '||COALESCE(description,'')||' '||COALESCE(saleNumber,'')||' '||COALESCE(shipmentNumber,'')||' '||COALESCE(instrumentNumber,'')||' '||COALESCE(createdBy,'')||' '||COALESCE(createdByEmail,'')) LIKE ?");params.push('%'+word+'%');
  }}
  const where=conditions.length?' WHERE '+conditions.join(' AND '):'';
  const summary=db.prepare(cte+` SELECT COUNT(*) count,ROUND(COALESCE(SUM(debit),0),2) debit,ROUND(COALESCE(SUM(credit),0),2) credit,
    ROUND(COALESCE(SUM(shipmentTryValue),0),2) deliveredValue,COUNT(DISTINCT CASE WHEN kind='SHIPMENT' AND status='DELIVERED' THEN shipmentId END) deliveredCount FROM events`+where).get(...params) as {count:number;debit:number;credit:number;deliveredValue:number;deliveredCount:number};
  const page=Math.min(filter.page,Math.max(1,Math.ceil(summary.count/50)));
  const rows=db.prepare(cte+` SELECT * FROM events`+where+` ORDER BY date DESC,kind DESC,CAST(substr(eventId,3) AS INTEGER) DESC${exportAll?"":" LIMIT 50 OFFSET ?"}`).all(...params,...(exportAll?[]:[(page-1)*50]));
  const quantities=db.prepare(cte+` SELECT UPPER(TRIM(COALESCE(NULLIF(TRIM(unit),''),'ADET'))) unit,ROUND(SUM(quantity),4) quantity FROM events`+where+(where?' AND':' WHERE')+` kind='SHIPMENT' AND status='DELIVERED' GROUP BY UPPER(TRIM(COALESCE(NULLIF(TRIM(unit),''),'ADET')))`).all(...params);
  const balanceParams:SQLInputValue[]=[];
  const balanceCustomer=(filter.customerId ? 'customer_id=?' : '1=1')+` AND customer_id IN (SELECT id FROM customers WHERE ${scope})`;if(filter.customerId)balanceParams.push(filter.customerId);
  const opening=filter.from ? (db.prepare(`SELECT ROUND(COALESCE(SUM(debit-credit),0),2) balance FROM account_transactions WHERE company=current_company() AND ${balanceCustomer} AND transaction_date<?`).get(...balanceParams,filter.from) as {balance:number}).balance : 0;
  const closing=(db.prepare(`SELECT ROUND(COALESCE(SUM(debit-credit),0),2) balance FROM account_transactions WHERE company=current_company() AND ${balanceCustomer}${filter.to?' AND transaction_date<=?':''}`).get(...balanceParams,...(filter.to?[filter.to]:[])) as {balance:number}).balance;
  return {rows,summary:{...summary,opening,closing,quantities},page,pageSize:50};
}

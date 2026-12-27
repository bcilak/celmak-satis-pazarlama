import type {Express,Request} from 'express';
import type {DatabaseSync} from 'node:sqlite';
import {z} from 'zod';
import {orderScope} from './businessScope.ts';
import {buyerCustomerSql} from './customerRoles.ts';
import {businessToday} from '../src/businessDate.ts';
export function registerAgroReport(app:Express,db:DatabaseSync,customerScope:(req:Request,alias?:string)=>string){
 app.get('/api/reports/agro',(req,res)=>{
  if(req.user.role!=='ADMIN'&&!req.user.permissions.includes('SALES'))return res.status(403).json({message:'Sipariş raporu yetkiniz bulunmuyor.'});
  const parsed=z.object({from:z.string().date().optional(),to:z.string().date().optional()}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({message:'Rapor tarihleri geçersiz.'});
  const today=businessToday(),from=parsed.data.from||`${today.slice(0,4)}-01-01`,to=parsed.data.to||today;
  if(from>to)return res.status(400).json({message:'Başlangıç tarihi bitiş tarihinden sonra olamaz.'});
  const rows=db.prepare(`WITH eligible AS (
    SELECT s.*,COALESCE(s.order_date,date(s.created_at)) reportDate,
      COALESCE((SELECT SUM(r.grand_total) FROM sale_returns r WHERE r.sale_id=s.id),0) returnTotal,
      COALESCE((SELECT SUM(r.subtotal) FROM sale_returns r WHERE r.sale_id=s.id),0) returnSubtotal
    FROM sales s WHERE s.status IN ('APPROVED','COMPLETED') AND COALESCE(s.order_date,date(s.created_at)) BETWEEN ? AND ? AND ${orderScope(req)}
   )
   SELECT c.id customerId,c.code customerCode,c.name customerName,c.active,c.is_foreign isForeign,
    COUNT(s.id) orderCount,MAX(s.reportDate) lastOrderDate,
    ROUND(COALESCE(SUM(ROUND(s.grand_total*s.exchange_rate,2)),0),2) salesTry,
    ROUND(COALESCE(SUM(ROUND(s.returnTotal*s.exchange_rate,2)),0),2) returnsTry,
    ROUND(COALESCE(SUM(ROUND((s.subtotal-s.returnSubtotal)*s.exchange_rate,2)),0),2) netSalesTry
   FROM customers c LEFT JOIN eligible s ON s.customer_id=c.id
   WHERE c.is_agro=1 AND ${buyerCustomerSql()} AND ${customerScope(req)}
   GROUP BY c.id ORDER BY netSalesTry DESC,c.name`).all(from,to) as {orderCount:number;salesTry:number;returnsTry:number;netSalesTry:number}[];
  const sum=(key:'orderCount'|'salesTry'|'returnsTry'|'netSalesTry')=>Number(rows.reduce((total,row)=>total+row[key],0).toFixed(2));
  res.json({from,to,rows,summary:{customers:rows.length,orderingCustomers:rows.filter(r=>r.orderCount>0).length,orders:sum('orderCount'),salesTry:sum('salesTry'),returnsTry:sum('returnsTry'),netSalesTry:sum('netSalesTry')}});
 });
}

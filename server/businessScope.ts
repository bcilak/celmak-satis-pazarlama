import {responsibleSaleSql} from "./responsibility.ts";
import type {Request} from 'express';
export function marketScope(req:Request,alias='c'){
 return req.query.market==='FOREIGN'?`${alias}.is_foreign=1`:req.query.market==='DOMESTIC'?`${alias}.is_foreign=0`:'1=1';
}
export function orderScope(req:Request,alias='s'){
 const filter=req.query.orderKind==='MACHINE'?`${alias}.order_kind='MACHINE'`:req.query.orderKind==='SPARE_PART'?`${alias}.order_kind='SPARE_PART'`:'1=1';
 return `(${responsibleSaleSql(req.user,alias)}) AND (${filter})`;
}

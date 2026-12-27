import {AsyncLocalStorage} from 'node:async_hooks';
export type Company='CELMAK'|'CELPA';
export const companyContext=new AsyncLocalStorage<Company>();
export const currentCompany=():Company=>companyContext.getStore()||'CELMAK';
export const companySql=(alias:string)=>`${alias}.company=current_company()`;
// customers.balance remains the historical CELMAK cache; CELPA is derived from its own ledger.
export const companyBalanceSql=(alias='customers')=>`CASE WHEN current_company()='CELMAK' THEN ${alias}.balance ELSE COALESCE((SELECT ROUND(SUM(cb.debit-cb.credit),2) FROM account_transactions cb WHERE cb.customer_id=${alias}.id AND cb.company=current_company()),0) END`;

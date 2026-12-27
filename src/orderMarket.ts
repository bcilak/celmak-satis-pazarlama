export type OrderMarket='ALL'|'DOMESTIC'|'FOREIGN';
export type MarketCustomer={isForeign?:number|boolean};
export function initialOrderMarket(search:string,scope?:string,access?:string):OrderMarket{
 if(access==='DOMESTIC')return 'DOMESTIC';
 const q=new URLSearchParams(search);if(access==='FOREIGN')return 'FOREIGN';if(scope==='FOREIGN'||q.get('company')==='CELPA')return 'FOREIGN';
 const m=q.get('market')||q.get('bolge');return m==='DOMESTIC'||m==='FOREIGN'?m:'ALL';
}
export function orderMarketCustomers<T extends MarketCustomer>(customers:T[],market:OrderMarket):T[]{return customers.filter(c=>market==='ALL'||Boolean(c.isForeign)===(market==='FOREIGN'))}
export function orderMarketCounts(customers:MarketCustomer[]){const foreign=customers.filter(c=>Boolean(c.isForeign)).length;return {ALL:customers.length,DOMESTIC:customers.length-foreign,FOREIGN:foreign}}

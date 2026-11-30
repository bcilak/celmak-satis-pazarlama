import type {DatabaseSync,SQLInputValue} from 'node:sqlite';
export function shipmentQuantityGroups(db:DatabaseSync,predicate:string,params:SQLInputValue[]=[]){
 const rows=db.prepare(`SELECT shi.shipment_id shipmentId,UPPER(TRIM(COALESCE(NULLIF(TRIM(p.unit),''),'ADET'))) unit,ROUND(SUM(shi.quantity),4) quantity FROM shipment_items shi JOIN products p ON p.id=shi.product_id JOIN shipments sh ON sh.id=shi.shipment_id JOIN customers c ON c.id=sh.customer_id WHERE ${predicate} GROUP BY shi.shipment_id,UPPER(TRIM(COALESCE(NULLIF(TRIM(p.unit),''),'ADET')))` ).all(...params) as {shipmentId:number;unit:string;quantity:number}[];
 const grouped=new Map<number,{unit:string;quantity:number}[]>();
 for(const {shipmentId,unit,quantity} of rows){const values=grouped.get(shipmentId)||[];values.push({unit,quantity});grouped.set(shipmentId,values);}
 return grouped;
}

import {matchesWords} from './search.ts';
export type ShipmentFilterRow={id:number;number:string;customerName:string;saleNumber:string;status:string;plannedDate:string;actualDate?:string;vehiclePlate?:string;driverName?:string;recipientName?:string;dispatchNumber?:string;deliveryAddress?:string};
export function filterShipments<T extends ShipmentFilterRow>(items:T[],params:URLSearchParams):T[]{
 const id=Number(params.get('kayit'))||0,status=params.get('durum')||'ALL',query=params.get('ara')||'',from=params.get('baslangic')||'',to=params.get('bitis')||'';
 return items.filter(item=>{
  const date=item.status==='DELIVERED'&&item.actualDate?item.actualDate:item.plannedDate;
  return (!id||item.id===id)&&(status==='ALL'||(status==='OPEN'?!['DELIVERED','CANCELLED'].includes(item.status):item.status===status))&&(!from||date>=from)&&(!to||date<=to)&&matchesWords([item.number,item.saleNumber,item.customerName,item.vehiclePlate,item.driverName,item.recipientName,item.dispatchNumber,item.deliveryAddress].filter(Boolean).join(' '),query);
 });
}

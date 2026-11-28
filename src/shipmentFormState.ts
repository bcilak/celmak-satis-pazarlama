export type ShipmentEditValues={vehiclePlate:string;driverName:string;recipientName:string;dispatchNumber:string;actualDate:string};
export function shipmentEditValues(shipment:{vehiclePlate?:string|null;driverName?:string|null;recipientName?:string|null;dispatchNumber?:string|null;actualDate?:string|null},today:string):ShipmentEditValues {
  return {vehiclePlate:shipment.vehiclePlate||"",driverName:shipment.driverName||"",recipientName:shipment.recipientName||"",dispatchNumber:shipment.dispatchNumber||"",actualDate:shipment.actualDate?.slice(0,10)||today};
}

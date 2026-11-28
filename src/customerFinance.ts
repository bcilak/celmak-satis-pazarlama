export function canReadCustomerHistory(user:{role:string;permissions?:string[]}):boolean {
  return user.role==="ADMIN" || !!user.permissions?.includes("CUSTOMERS") && (user.permissions.includes("RECEIPTS") || ["SALES","ACCOUNTING","AUDITOR"].includes(user.role));
}
export function remainingScheduleAmount(row:{amount:number;paidAmount?:number}):number {
  return Math.max(0,Number((row.amount-(row.paidAmount||0)).toFixed(2)));
}
export function isOpenCustomerSchedule(row:{amount:number;paidAmount?:number;status:string;saleStatus:string}):boolean {
  return ["APPROVED","COMPLETED"].includes(row.saleStatus)&&!["PAID","CANCELLED"].includes(row.status)&&remainingScheduleAmount(row)>0.009;
}
const receivedTypes=new Set(["CASH_RECEIPT","CARD_RECEIPT","BANK_RECEIPT","DOWN_PAYMENT","INSTRUMENT_RECEIPT","INSTRUMENT_RECEIVED","INSTRUMENT_RECOVERED"]);
export function isReceivedPayment(row:{transactionType:string;credit:number;isReversed?:boolean|number}):boolean{return !row.isReversed&&row.credit>0&&receivedTypes.has(row.transactionType);}

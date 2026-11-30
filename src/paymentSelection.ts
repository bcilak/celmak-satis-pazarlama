export type SelectedPaymentRow = { paymentType: string; dueDate: string; amount: number };
export const paymentChoices = [
  ["CASH", "Nakit"], ["CREDIT_CARD", "Kredi kartı"], ["BANK_TRANSFER", "Havale / EFT"], ["OPEN_ACCOUNT", "Evraksız alacak"],
  ["CHECK", "Çek"], ["PROMISSORY_NOTE", "Senet"],
] as const;
export function removePaymentMethod<T extends SelectedPaymentRow>(rows: T[], type: string): T[] {
  return rows.filter(row => row.paymentType !== type);
}
export function addPaymentMethod(rows: SelectedPaymentRow[], type: string, dueDate: string, amount: number): SelectedPaymentRow[] {
  return rows.some(row => row.paymentType === type) ? rows : [...rows, { paymentType: type, dueDate, amount }];
}

export function distributedPaymentTypes(rows:SelectedPaymentRow[],requestedCount:number):string[] {
  const types=Array.from(new Set(rows.map(row=>row.paymentType)));
  if(!types.length)types.push("CHECK");
  const count=Math.max(types.length,Math.min(24,Math.max(1,Math.trunc(requestedCount)||1)));
  return Array.from({length:count},(_,index)=>types[index%types.length]);
}

/** A fully advance-funded order has no remaining installments to complete. */
export function hasIncompleteSplitPayment(method:string,fullyFromAdvance:boolean,rows:SelectedPaymentRow[]):boolean {
  return method==="SPLIT"&&!fullyFromAdvance&&(!rows.length||rows.some(row=>!Number.isFinite(row.amount)||row.amount<=0||!row.dueDate));
}

/** Money allocation is in cents. A plan never proves that money or an instrument was received. */
export function allocateAccountExcess<T extends {amount:number}>(rows:T[],orderTarget:number){
 let remaining=Math.max(0,Math.round(orderTarget*100));
 return rows.map(row=>{const cents=Math.round(row.amount*100),order=Math.min(remaining,cents);remaining-=order;return {...row,accountAmount:(cents-order)/100};});
}
export function receiptAllocation(amount:number,remaining:number,scheduleAmount:number,accountAmount:number,accountPaid=0){
 const cents=(v:number)=>Math.round(v*100);
 const applied=Math.min(cents(amount),Math.max(0,cents(remaining)));
 const paid=cents(scheduleAmount)-cents(remaining);
 const orderRemaining=Math.max(0,cents(scheduleAmount)-cents(accountAmount)-(paid-cents(accountPaid)));
 const withinAccount=Math.max(0,applied-orderRemaining);
 return {scheduleAmount:applied/100,accountAmount:(cents(amount)-applied+withinAccount)/100};
}

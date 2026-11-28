/** Match the server: round each refunded line before adding the document total. */
export function returnTotal(lines:{lineTotal:number;quantity:number;returnQuantity:number}[]):number {
  return Number(lines.reduce((sum,line)=>sum+Number((line.lineTotal/line.quantity*line.returnQuantity).toFixed(2)),0).toFixed(2));
}

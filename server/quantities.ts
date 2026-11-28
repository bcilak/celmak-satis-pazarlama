/** Remove binary floating-point residue without rounding quantities to whole units. */
export function remainingQuantity(sold:number,allocated:number):number {
  const remainder=sold-allocated;
  const scale=Math.max(Math.abs(sold),Math.abs(allocated),Number.MIN_VALUE);
  if(remainder<=0||Math.abs(remainder)<=Number.EPSILON*scale*8)return 0;
  return Number(remainder.toPrecision(15));
}

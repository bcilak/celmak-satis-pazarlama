import {trailerInput} from './trailerConfigurations.ts';
export type OrderCopySource = {
  sale: {
    customerId: number;
    orderKind: string;
    currency: string;
    exchangeRate: number;
  };
  items: {
    trailerConfigJson?:string|null;productId: number;
    quantity: number;
    vatRate: number;
    lineTotal: number;
  }[];
};
/** Only prepare editable fields; never copy IDs, collections, advances or approvals. */
export function prepareOrderCopy(
  source: OrderCopySource,
  activeCustomerIds: number[],
  today: string,
  rates: { currency: string; rate: number }[],
) {
  const currency = ["TRY", "USD", "EUR"].includes(source.sale.currency)
    ? source.sale.currency
    : "TRY";
  const rate = rates.find(
    (r) => r.currency === currency && Number.isFinite(r.rate) && r.rate > 0,
  )?.rate;
  return {
    customerId: activeCustomerIds.includes(source.sale.customerId)
      ? source.sale.customerId
      : 0,
    orderKind:
      source.sale.orderKind === "SPARE_PART" ? "SPARE_PART" : "MACHINE",
    currency,
    exchangeRate: currency === "TRY" ? 1 : rate || source.sale.exchangeRate,
    orderDate: today,
    formName: "",
    advanceAmount: 0,
    downPayment: 0,
    lines: source.items.map((item) => ({
      ...(item.trailerConfigJson?{trailerConfig:trailerInput(item.trailerConfigJson),lineKey:crypto.randomUUID()}:{}),productId: item.productId,
      quantity: item.quantity,
      unitPrice: Number((item.lineTotal / item.quantity).toFixed(2)),
      vatRate: item.vatRate,
    })),
  };
}

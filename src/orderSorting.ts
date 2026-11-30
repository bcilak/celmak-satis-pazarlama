export const orderSortOptions = [
  ["DATE_DESC", "Sipariş tarihi: yeniden eskiye"],
  ["DATE_ASC", "Sipariş tarihi: eskiden yeniye"],
  ["CREATED_DESC", "Sisteme eklenme: son eklenen"],
  ["CREATED_ASC", "Sisteme eklenme: ilk eklenen"],
  ["AMOUNT_DESC", "Tutar: yüksekten düşüğe (TL karşılığı)"],
  ["AMOUNT_ASC", "Tutar: düşükten yükseğe (TL karşılığı)"],
] as const;
export type OrderSort = (typeof orderSortOptions)[number][0];
export const defaultOrderSort: OrderSort = "DATE_DESC";
export const orderSortHints: Record<OrderSort, string> = {
  DATE_DESC:
    "Formda seçilen sipariş tarihi en yeni olan üsttedir; bu tarih geçmiş tarihli girilebilir. Aynı tarihte son eklenen önce gelir.",
  DATE_ASC:
    "Formda seçilen sipariş tarihi en eski olan üsttedir; bu tarih geçmiş tarihli girilebilir. Aynı tarihte son eklenen önce gelir.",
  CREATED_DESC:
    "Siparişin sisteme ilk oluşturulduğu kayıt sırasına göre son eklenen önce gelir. Sonradan düzenlemek bu sırayı değiştirmez.",
  CREATED_ASC:
    "Siparişin sisteme ilk oluşturulduğu kayıt sırasına göre ilk eklenen önce gelir. Sonradan düzenlemek bu sırayı değiştirmez.",
  AMOUNT_DESC: "Sipariş kuru ile TL karşılığı en yüksek olan önce gelir.",
  AMOUNT_ASC: "Sipariş kuru ile TL karşılığı en düşük olan önce gelir.",
};

export function readOrderSort(value: unknown): OrderSort {
  return orderSortOptions.some(([key]) => key === value)
    ? (value as OrderSort)
    : defaultOrderSort;
}
const dateSql = "COALESCE(s.order_date,date(s.created_at))";
const clauses: Record<OrderSort, string> = {
  DATE_DESC: `${dateSql} DESC,s.id DESC`,
  DATE_ASC: `${dateSql} ASC,s.id DESC`,
  CREATED_DESC: "s.id DESC",
  CREATED_ASC: "s.id ASC",
  AMOUNT_DESC: `ROUND(s.grand_total*s.exchange_rate,2) DESC,${dateSql} DESC,s.id DESC`,
  AMOUNT_ASC: `ROUND(s.grand_total*s.exchange_rate,2) ASC,${dateSql} DESC,s.id DESC`,
};
export function orderSortSql(value: unknown): string {
  return clauses[readOrderSort(value)];
}
type SortableOrder = {
  id: number;
  orderDate?: string;
  createdAt: string;
  grandTotal: number;
  exchangeRate?: number;
};
export function sortOrders<T extends SortableOrder>(
  rows: T[],
  value: unknown,
): T[] {
  const sort = readOrderSort(value),
    date = (row: T) => (row.orderDate || row.createdAt).slice(0, 10),
    amount = (row: T) =>
      Math.round(row.grandTotal * (row.exchangeRate ?? 1) * 100);
  return [...rows].sort((a, b) => {
    if (sort === "CREATED_ASC") return a.id - b.id;
    if (sort === "CREATED_DESC") return b.id - a.id;
    if (sort === "DATE_ASC")
      return date(a).localeCompare(date(b)) || b.id - a.id;
    const byDate = date(b).localeCompare(date(a)) || b.id - a.id;
    if (sort === "AMOUNT_ASC") return amount(a) - amount(b) || byDate;
    if (sort === "AMOUNT_DESC") return amount(b) - amount(a) || byDate;
    return byDate;
  });
}
export function orderDateRange(
  kind: "MONTH" | "YEAR" | "LAST_30",
  today: string,
) {
  const from =
    kind === "MONTH"
      ? today.slice(0, 7) + "-01"
      : kind === "YEAR"
        ? today.slice(0, 4) + "-01-01"
        : new Date(Date.parse(today + "T12:00:00Z") - 29 * 86400000)
            .toISOString()
            .slice(0, 10);
  return { from, to: today };
}

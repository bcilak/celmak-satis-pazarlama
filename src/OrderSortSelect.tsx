import { orderSortOptions, type OrderSort } from "./orderSorting";
export function OrderSortSelect({
  value,
  onChange,
}: {
  value: OrderSort;
  onChange: (value: OrderSort) => void;
}) {
  return (
    <label className="field order-sort-select">
      <span>Sıralama</span>
      <select
        aria-label="Sipariş sıralaması"
        value={value}
        onChange={(e) => onChange(e.target.value as OrderSort)}
      >
        {orderSortOptions.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
      <small className="field-help">Onay ve revizyon tarihleri bu sıralamalarda esas alınmaz.</small>
    </label>
  );
}

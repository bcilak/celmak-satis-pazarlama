/** Legacy untagged customers have the same retail role used by the customer UI. */
export function buyerCustomerSql(alias = "c") {
  return `(EXISTS(SELECT 1 FROM customer_tags ct WHERE ct.customer_id=${alias}.id AND ct.tag IN ('CUSTOMER','DEALER')) OR NOT EXISTS(SELECT 1 FROM customer_tags ct WHERE ct.customer_id=${alias}.id))`;
}

import type {DatabaseSync} from "node:sqlite";
export function customerAccountTransactions(db:DatabaseSync,customerId:number) {
  return db.prepare(`SELECT t.id,t.transaction_type transactionType,t.transaction_date transactionDate,t.description,t.debit,t.credit,t.currency,t.foreign_amount foreignAmount,t.exchange_rate exchangeRate,t.source_type sourceType,t.source_id sourceId,t.reversal_of_id reversalOfId,EXISTS(SELECT 1 FROM account_transactions reversal WHERE reversal.reversal_of_id=t.id) isReversed,u.name createdBy,u.email createdByEmail,
    SUM(t.debit-t.credit) OVER (ORDER BY t.transaction_date,t.id) runningBalance
    FROM account_transactions t LEFT JOIN users u ON u.id=t.created_by WHERE t.company=current_company() AND t.customer_id=? ORDER BY t.transaction_date DESC,t.id DESC`).all(customerId);
}

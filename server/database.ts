import {changeContext} from './changeContext.ts'
import {importCatalogPhotos} from './catalogPhotos.ts'
import {currentCompany} from './companyContext.ts'
import { retireDemoSpareParts } from './demo-parts.ts'
import { machineCatalog } from './machine-catalog.ts'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, scryptSync } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// Sunucuda kalıcı veri dizinini dışarıdan (DATA_DIR) alır; yerel
// geliştirmede proje içindeki data klasörü kullanılmaya devam eder.
const dataDir = process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : resolve(root, 'data')
mkdirSync(dataDir, { recursive: true })

export const db = new DatabaseSync(resolve(dataDir, 'celmak.db'))
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
db.function('current_company',()=>currentCompany())

export function transaction<T>(work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN','SALES','ACCOUNTING','SHIPPING','AUDITOR')),
      email TEXT NOT NULL UNIQUE,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS user_permissions (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permission TEXT NOT NULL,
      granted_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(user_id,permission)
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      tax_number TEXT,
      phone TEXT,
      email TEXT,
      city TEXT,
      payment_term_days INTEGER NOT NULL DEFAULT 30,
      risk_limit REAL NOT NULL DEFAULT 0,
      balance REAL NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customer_tags (
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      tag TEXT NOT NULL CHECK(tag IN ('CUSTOMER','SUPPLIER','DEALER')),
      PRIMARY KEY(customer_id,tag)
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      minimum_price REAL NOT NULL,
      vat_rate REAL NOT NULL,
      stock_quantity REAL NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      created_by INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PENDING_APPROVAL','REVISION_REQUESTED','REJECTED','APPROVED','COMPLETED','CANCELLED')),
      payment_method TEXT NOT NULL,
      payment_term_days INTEGER NOT NULL,
      subtotal REAL NOT NULL,
      vat_total REAL NOT NULL,
      grand_total REAL NOT NULL,
      down_payment REAL NOT NULL DEFAULT 0,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity REAL NOT NULL CHECK(quantity > 0),
      unit_price REAL NOT NULL CHECK(unit_price >= 0),
      vat_rate REAL NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      requested_by INTEGER NOT NULL REFERENCES users(id),
      assigned_to INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','REVISION_REQUESTED')),
      reason TEXT,
      requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      decided_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT,
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      old_value TEXT,
      new_value TEXT,
      ip_address TEXT,
      correlation_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TRIGGER IF NOT EXISTS audit_logs_no_update
    BEFORE UPDATE ON audit_logs BEGIN
      SELECT RAISE(ABORT, 'Denetim kayıtları değiştirilemez');
    END;

    CREATE TRIGGER IF NOT EXISTS audit_logs_no_delete
    BEFORE DELETE ON audit_logs BEGIN
      SELECT RAISE(ABORT, 'Denetim kayıtları silinemez');
    END;

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS exchange_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      currency TEXT NOT NULL CHECK(currency IN ('USD','EUR')),
      rate_date TEXT NOT NULL,
      rate REAL NOT NULL CHECK(rate > 0),
      source TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(currency, rate_date, source)
    );

    CREATE TABLE IF NOT EXISTS payment_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales(id),
      sequence_no INTEGER NOT NULL,
      payment_type TEXT NOT NULL CHECK(payment_type IN ('CASH','CREDIT_CARD','BANK_TRANSFER','CHECK','PROMISSORY_NOTE')),
      due_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      paid_amount REAL NOT NULL DEFAULT 0 CHECK(paid_amount >= 0),
      currency TEXT NOT NULL DEFAULT 'TRY',
      exchange_rate REAL NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED','INSTRUMENT_CREATED','PAID','CANCELLED')),
      UNIQUE(sale_id, sequence_no)
    );

    CREATE TABLE IF NOT EXISTS negotiable_instruments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      instrument_type TEXT NOT NULL CHECK(instrument_type IN ('CHECK','PROMISSORY_NOTE')),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      sale_id INTEGER REFERENCES sales(id),
      payment_schedule_id INTEGER REFERENCES payment_schedules(id),
      issuer TEXT,
      bank_name TEXT,
      serial_number TEXT,
      issue_date TEXT,
      due_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      currency TEXT NOT NULL DEFAULT 'TRY',
      exchange_rate REAL NOT NULL DEFAULT 1,
      try_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED','IN_PORTFOLIO','GIVEN_TO_BANK','COLLECTED','BOUNCED','PROTESTED','RETURNED','ENDORSED','ASSIGNED','CANCELLED')),
      current_holder TEXT,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS instrument_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instrument_id INTEGER NOT NULL REFERENCES negotiable_instruments(id),
      from_status TEXT,
      to_status TEXT NOT NULL,
      counterparty TEXT,
      movement_date TEXT NOT NULL,
      exchange_rate REAL,
      note TEXT,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS e_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_type TEXT NOT NULL CHECK(document_type IN ('E_INVOICE','E_ARCHIVE','E_DISPATCH')),
      source_type TEXT NOT NULL CHECK(source_type IN ('SALE','SHIPMENT')),
      source_id INTEGER NOT NULL,
      provider TEXT NOT NULL,
      external_id TEXT,
      uuid TEXT,
      document_number TEXT,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PENDING_APPROVAL','QUEUED','SENT','COMPLETED','REJECTED','CANCELLED','ERROR')),
      error_code TEXT,
      error_message TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      sent_at TEXT,
      completed_at TEXT,
      UNIQUE(document_type, source_type, source_id)
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT UNIQUE,
      sale_id INTEGER NOT NULL REFERENCES sales(id),
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      planned_date TEXT NOT NULL,
      actual_date TEXT,
      delivery_address TEXT NOT NULL,
      vehicle_plate TEXT,
      driver_name TEXT,
      dispatch_number TEXT,
      recipient_name TEXT,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED','PREPARING','READY','IN_TRANSIT','PARTIALLY_DELIVERED','DELIVERED','CANCELLED')),
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shipment_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shipment_id INTEGER NOT NULL REFERENCES shipments(id),
      sale_item_id INTEGER NOT NULL REFERENCES sale_items(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity REAL NOT NULL CHECK(quantity > 0),
      UNIQUE(shipment_id, sale_item_id)
    );

    CREATE TABLE IF NOT EXISTS account_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      transaction_type TEXT NOT NULL,
      transaction_date TEXT NOT NULL,
      description TEXT NOT NULL,
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'TRY',
      foreign_amount REAL NOT NULL DEFAULT 0,
      exchange_rate REAL NOT NULL DEFAULT 1,
      source_type TEXT NOT NULL,
      source_id INTEGER NOT NULL,
      reversal_of_id INTEGER REFERENCES account_transactions(id),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(source_type,source_id,transaction_type)
    );

    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      sale_id INTEGER REFERENCES sales(id),
      payment_schedule_id INTEGER REFERENCES payment_schedules(id),
      method TEXT NOT NULL CHECK(method IN ('CASH','CREDIT_CARD','BANK_TRANSFER','CHECK','PROMISSORY_NOTE','REFUND')),
      receipt_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount>0),
      currency TEXT NOT NULL DEFAULT 'TRY',
      exchange_rate REAL NOT NULL DEFAULT 1,
      try_amount REAL NOT NULL,
      reference TEXT,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('COMPLETED','REVERSED')),
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS treasury_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instrument_id INTEGER REFERENCES negotiable_instruments(id),
      transaction_type TEXT NOT NULL CHECK(transaction_type IN ('CHECK_COLLECTION','CHECK_DISCOUNT')),
      transaction_date TEXT NOT NULL,
      currency TEXT NOT NULL,
      gross_amount REAL NOT NULL,
      bank_amount REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      commission_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      other_fee_amount REAL NOT NULL DEFAULT 0,
      counterparty TEXT,
      reference TEXT,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(instrument_id,transaction_type)
    );

    CREATE TABLE IF NOT EXISTS reconciliations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      statement_date TEXT NOT NULL,
      system_balance REAL NOT NULL,
      declared_balance REAL NOT NULL,
      difference REAL NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('MATCHED','DISPUTED','PENDING')),
      note TEXT,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      token_hash TEXT NOT NULL UNIQUE,
      device_name TEXT,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS delegations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL REFERENCES users(id),
      to_user_id INTEGER NOT NULL REFERENCES users(id),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'APPROVAL',
      active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS passkey_credentials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      credential_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      counter INTEGER NOT NULL DEFAULT 0,
      transports TEXT,
      device_name TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_used_at TEXT
    );

    CREATE TABLE IF NOT EXISTS auth_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      challenge TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('REGISTER','AUTHENTICATE')),
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `)

  db.exec(`CREATE TABLE IF NOT EXISTS check_advances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT NOT NULL UNIQUE,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    target_amount REAL,
    total_amount REAL NOT NULL,
    currency TEXT NOT NULL,
    exchange_rate REAL NOT NULL,
    received_date TEXT NOT NULL,
    note TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`)
  // Snapshot identity for new audit events without rewriting immutable historical rows.
  addColumn('notifications', 'approval_id', 'INTEGER REFERENCES approvals(id)')
  addColumn('approvals', 'decided_by_name', 'TEXT')
  addColumn('approvals', 'decided_by_user_id', 'INTEGER REFERENCES users(id)')
  addColumn('approvals', 'decided_by_email', 'TEXT')
  addColumn('audit_logs', 'actor_name', 'TEXT')
  addColumn('audit_logs', 'actor_email', 'TEXT')
  addColumn('audit_logs', 'change_reason', 'TEXT')
  addColumn('audit_logs', 'change_confirmed', 'INTEGER NOT NULL DEFAULT 0')
  addColumn('audit_logs', 'record_company', 'TEXT')
  db.exec('CREATE INDEX IF NOT EXISTS account_transactions_reversal_idx ON account_transactions(reversal_of_id)')
  addColumn('check_advances', 'request_hash', 'TEXT')
  addColumn('negotiable_instruments', 'check_advance_id', 'INTEGER REFERENCES check_advances(id)')

  addColumn('sale_items','trailer_config_json','TEXT')
  addColumn('products','export_config_only','INTEGER NOT NULL DEFAULT 0')
  addColumn('sales','foreign_payment_terms','TEXT')
  addColumn('payment_schedules','foreign_condition',"TEXT NOT NULL DEFAULT ''")
  addColumn('payment_schedules','foreign_row','INTEGER NOT NULL DEFAULT -1')
  addColumn('payment_schedules','foreign_label',"TEXT NOT NULL DEFAULT ''")
  addColumn('payment_schedules','due_basis',"TEXT NOT NULL DEFAULT 'FIXED'")
  addColumn('payment_schedules','base_date',"TEXT NOT NULL DEFAULT ''")
  addColumn('payment_schedules','term_days','INTEGER NOT NULL DEFAULT 0')
  addColumn('payment_schedules','foreign_percent','REAL')
  addColumn('payment_schedules','foreign_method',"TEXT NOT NULL DEFAULT ''")
  addColumn('payment_schedules','expected_collection_date',"TEXT NOT NULL DEFAULT ''")
  addColumn('payment_schedules','collection_note',"TEXT NOT NULL DEFAULT ''")
  // Recover percentages only from the current explicit plan, never from money after advance allocation.
  db.exec(`UPDATE payment_schedules AS ps SET foreign_percent=(SELECT CASE WHEN json_valid(s.foreign_payment_terms) THEN json_extract(s.foreign_payment_terms,'$.rows['||ps.foreign_row||'].percent') ELSE NULL END FROM sales s WHERE s.id=ps.sale_id) WHERE foreign_percent IS NULL AND foreign_row>=0 AND foreign_label<>''`)

  // Empty due_date means event/date pending for export terms; never compare it as overdue.
  addColumn('customers', 'is_agro', 'INTEGER NOT NULL DEFAULT 0 CHECK(is_agro IN (0,1))')
  db.exec('CREATE INDEX IF NOT EXISTS customers_agro_idx ON customers(is_agro)')
  addColumn('customers', 'code_source', "TEXT NOT NULL DEFAULT 'AUTO'")
  addColumn('customers', 'external_system', 'TEXT')
  addColumn('customers', 'external_id', 'TEXT')
  addColumn('products', 'inventory_source', "TEXT NOT NULL DEFAULT 'LOCAL'")
  addColumn('products', 'external_system', 'TEXT')
  addColumn('products', 'external_id', 'TEXT')
  addColumn('products', 'part_category', "TEXT NOT NULL DEFAULT 'MACHINE'")
  addColumn('products', 'product_group', 'TEXT')
  addColumn('products', 'product_subgroup', 'TEXT')
  addColumn('products', 'manufacturer_model', 'TEXT')
  addColumn('products', 'manual_price', 'INTEGER NOT NULL DEFAULT 0')
  addColumn('products', 'stock_tracking', 'INTEGER NOT NULL DEFAULT 1')
  addColumn('products', 'catalog_source', 'TEXT')
  addColumn('sales', 'form_name', 'TEXT')
  addColumn('sales', 'order_kind', "TEXT NOT NULL DEFAULT 'MACHINE'")
  addColumn('sales', 'advance_amount', 'REAL NOT NULL DEFAULT 0')
  addColumn('sales', 'overpayment_amount', 'REAL NOT NULL DEFAULT 0')
  addColumn('sales', 'overpayment_policy', 'TEXT')
  addColumn('payment_schedules', 'account_amount', 'REAL NOT NULL DEFAULT 0')
  addColumn('receipts', 'account_amount', 'REAL NOT NULL DEFAULT 0')
  addColumn('receipts', 'schedule_amount', 'REAL')
  addColumn('sales', 'shortfall_amount', 'REAL NOT NULL DEFAULT 0')
  addColumn('sales', 'shortfall_policy', 'TEXT')
  addColumn('sales', 'currency', "TEXT NOT NULL DEFAULT 'TRY'")
  addColumn('sales', 'exchange_rate', 'REAL NOT NULL DEFAULT 1')
  addColumn('sales', 'exchange_rate_date', 'TEXT')
  addColumn('sales', 'instrument_type', 'TEXT')
  addColumn('sales', 'instrument_count', 'INTEGER NOT NULL DEFAULT 0')
  addColumn('sales', 'first_due_date', 'TEXT')
  addColumn('sales', 'due_interval_days', 'INTEGER')
  addColumn('sales', 'term_installment_count', 'INTEGER NOT NULL DEFAULT 1')
  addColumn('sales', 'approval_assignee_id', 'INTEGER REFERENCES users(id)')
  addColumn('payment_schedules', 'paid_amount', 'REAL NOT NULL DEFAULT 0')
  addColumn('instrument_movements', 'discount_rate', 'REAL')
  addColumn('instrument_movements', 'fee_amount', 'REAL')
  addColumn('instrument_movements', 'net_amount', 'REAL')
  addColumn('instrument_movements', 'commission_amount', 'REAL')
  addColumn('instrument_movements', 'tax_amount', 'REAL')
  addColumn('instrument_movements', 'pricing_method', 'TEXT')
  addColumn('instrument_movements', 'annual_rate', 'REAL')
  addColumn('instrument_movements', 'days_to_maturity', 'INTEGER')
  addColumn('instrument_movements', 'with_recourse', 'INTEGER')
  addColumn('instrument_movements', 'movement_kind', 'TEXT')
  addColumn('instrument_movements', 'counterparty_customer_id', 'INTEGER REFERENCES customers(id)')
  addColumn('instrument_movements', 'settlement_amount', 'REAL')
  addColumn('instrument_movements', 'cash_amount', 'REAL NOT NULL DEFAULT 0')
  addColumn('instrument_movements', 'finance_cost', 'REAL NOT NULL DEFAULT 0')
  addColumn('instrument_movements', 'document_reference', 'TEXT')
  addColumn('users', 'password_hash', 'TEXT')
  addColumn('users', 'totp_secret', 'TEXT')
  addColumn('users', 'two_factor_enabled', 'INTEGER NOT NULL DEFAULT 0')
  addColumn('users', 'password_changed_at', 'TEXT')
  addColumn('users', 'permissions_configured', 'INTEGER NOT NULL DEFAULT 0')
  // Yöneticinin verdiği geçici parolayla giren kullanıcı önce kendi parolasını belirlemelidir.
  addColumn('users', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0')
  addColumn('customers', 'is_test', 'INTEGER NOT NULL DEFAULT 0')
  addColumn('customers', 'note', 'TEXT')
  addColumn('customers', 'district', 'TEXT')
  addColumn('customers', 'address', 'TEXT')
  addColumn('customers', 'tax_office', 'TEXT')
  addColumn('users','market_access',"TEXT NOT NULL DEFAULT 'ALL' CHECK(market_access IN ('ALL','DOMESTIC','FOREIGN'))")
  // Named account policy changes users only; customer/order/financial records are untouched.
  db.prepare("UPDATE users SET market_access='FOREIGN' WHERE lower(email)='bulent@celmak.com'").run()
  db.prepare("UPDATE users SET market_access='DOMESTIC' WHERE lower(email) IN ('serkan@celmak.com','zafer@celmak.com') OR lower(name) IN ('serkan kaça','zafer günday')").run()
  addColumn('users','responsibility_scope',"TEXT NOT NULL DEFAULT 'ALL' CHECK(responsibility_scope IN ('ALL','FOREIGN','SPARE_PART'))")
  db.prepare("UPDATE users SET responsibility_scope='FOREIGN' WHERE lower(email)='bulent@celmak.com' AND role='SALES'").run()
  addColumn('sales','responsible_user_id','INTEGER REFERENCES users(id)')
  addColumn('sales','approval_required','INTEGER CHECK(approval_required IN (0,1))')

  addColumn('customers', 'is_foreign', 'INTEGER NOT NULL DEFAULT 0 CHECK(is_foreign IN (0,1))')
  addColumn('customers', 'country', 'TEXT')
  addColumn('customers', 'customer_kind', "TEXT NOT NULL DEFAULT 'COMPANY'")
  db.exec(`CREATE TABLE IF NOT EXISTS part_catalog_entries (
    id INTEGER PRIMARY KEY, source_key TEXT NOT NULL UNIQUE, product_id INTEGER NOT NULL REFERENCES products(id),
    model TEXT NOT NULL, section TEXT NOT NULL, position TEXT, assembly_quantity REAL,
    dealer_price REAL, retail_price REAL, source TEXT NOT NULL, page INTEGER NOT NULL, warning TEXT
  ); CREATE INDEX IF NOT EXISTS part_catalog_product_idx ON part_catalog_entries(product_id)`)
  db.exec('CREATE TABLE IF NOT EXISTS customer_catalog_imports (catalog_key TEXT PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
  addColumn('part_catalog_entries', 'source_name', 'TEXT')
  // Satınalma uygulamasındaki tedarikçi ile cari arasındaki kalıcı bağ (bir tedarikçi ↔ bir cari).
  // Cari kaydı ve bakiyesi burada kalır; satınalma yalnızca kimlik/iletişim bilgisinin kaynağıdır.
  db.exec(`CREATE TABLE IF NOT EXISTS customer_supplier_links (
    purchasing_supplier_id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL UNIQUE REFERENCES customers(id),
    supplier_code TEXT,
    linked_by INTEGER REFERENCES users(id),
    linked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_synced_at TEXT
  )`)
  // Siparişte tek seferlik yazılan, katalogda görünmeyen ürün (ör. "Römork 5 ton, 5 lastikli").
  addColumn('products', 'is_custom', 'INTEGER NOT NULL DEFAULT 0')
  // Açılış bakiyesi (devir) düzeltmeleri: muhasebe kaydı değiştirilmez, fark ayrı satırla işlenir.
  db.exec(`CREATE TABLE IF NOT EXISTS opening_balance_adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    adjustment_date TEXT NOT NULL,
    previous_amount REAL NOT NULL,
    new_amount REAL NOT NULL,
    currency TEXT NOT NULL,
    exchange_rate REAL NOT NULL,
    reason TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`)
  addColumn('sales', 'card_installments', 'INTEGER')
  // Sipariş tarihi: geçmiş tarihli sipariş girilebilsin diye kayıt zamanından (created_at) ayrı tutulur.
  addColumn('sales', 'order_date', 'TEXT')
  db.exec("UPDATE sales SET order_date=date(created_at) WHERE order_date IS NULL")

  // Onaylı sipariş revizyonları: kalem/fiyat değişikliği ve fark tutarının cariye işlenmesi.
  db.exec(`CREATE TABLE IF NOT EXISTS sale_amendments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number TEXT UNIQUE,
    sale_id INTEGER NOT NULL REFERENCES sales(id),
    amendment_date TEXT NOT NULL,
    reason TEXT NOT NULL,
    previous_total REAL NOT NULL,
    new_total REAL NOT NULL,
    difference REAL NOT NULL,
    currency TEXT NOT NULL,
    exchange_rate REAL NOT NULL,
    settlement TEXT NOT NULL,
    settlement_due_date TEXT,
    changes_json TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`)
  // Revizyonda ödeme planı yeniden düzenlendiyse eski/yeni plan özeti.
  addColumn('sale_amendments', 'payment_plan_json', 'TEXT')

  // Sipariş iadeleri: sevk edilmiş ürünlerin geri alınması ve cariye alacak kaydı.
  db.exec(`CREATE TABLE IF NOT EXISTS sale_returns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number TEXT UNIQUE,
    sale_id INTEGER NOT NULL REFERENCES sales(id),
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    return_date TEXT NOT NULL,
    reason TEXT NOT NULL,
    subtotal REAL NOT NULL,
    vat_total REAL NOT NULL,
    grand_total REAL NOT NULL,
    currency TEXT NOT NULL,
    exchange_rate REAL NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS sale_return_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    return_id INTEGER NOT NULL REFERENCES sale_returns(id),
    sale_item_id INTEGER NOT NULL REFERENCES sale_items(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity REAL NOT NULL CHECK(quantity > 0),
    vat_rate REAL NOT NULL,
    line_net REAL NOT NULL,
    line_total REAL NOT NULL
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS sale_revision_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL REFERENCES sales(id),
    requested_by INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','REVISION_REQUESTED')),
    payload_json TEXT NOT NULL,
    preview_json TEXT NOT NULL,
    base_snapshot TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    decided_at TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_pending_sale_revision ON sale_revision_requests(sale_id) WHERE status='PENDING';`)
  addColumn('approvals', 'revision_request_id', 'INTEGER REFERENCES sale_revision_requests(id)')
  // Informational list only: no customer balances, ledger, receipts or alerts are changed.
  if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='doubtful_receivables'").get()) {
    transaction(() => {
      db.exec(`CREATE TABLE doubtful_receivables (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_name TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK(amount_cents>=0),
        note TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`)
      const add=db.prepare('INSERT INTO doubtful_receivables(customer_name,amount_cents,note) VALUES (?,?,?)')
      add.run('TRUVA TRAKTÖR YEDEK PARÇA SAN. TİC. LTD. ŞTİ.',31363500,'')
      add.run('SERDAR TATAR TARIM MAKİNA SANAYİ VE TİCARET LTD ŞTİ',54678400,'')
      add.run('ALİMAR MAKİNA SAN. TİC. AŞ.',3702250,'')
      add.run('ALİMAR MAKİNA SAN. TİC. AŞ.',3908751,'2018 yılından kalan bakiye')
    })
  }
  addColumn('doubtful_receivables', 'market', "TEXT NOT NULL DEFAULT 'UNSPECIFIED'")
  db.exec(`CREATE TABLE IF NOT EXISTS advance_balance_adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    previous_balance REAL NOT NULL,
    target_balance REAL NOT NULL,
    reason TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`)
  db.exec(`CREATE TABLE IF NOT EXISTS mutation_requests (
    request_key TEXT PRIMARY KEY,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    payload_hash TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`)
  for(const table of ['sales','receipts','negotiable_instruments','shipments','account_transactions','reconciliations','opening_balance_adjustments','advance_balance_adjustments','sale_returns','sale_amendments','check_advances']){
    addColumn(table,'company',"TEXT NOT NULL DEFAULT 'CELMAK' CHECK(company IN ('CELMAK','CELPA'))")
    db.exec(`CREATE INDEX IF NOT EXISTS ${table}_company_idx ON ${table}(company)`)
  }
  const ledgerSchema=db.prepare("SELECT sql FROM sqlite_master WHERE name='account_transactions'").get() as {sql:string}
  if(!ledgerSchema.sql.includes('UNIQUE(company,source_type,source_id,transaction_type)')){
    const objects=db.prepare("SELECT sql FROM sqlite_master WHERE tbl_name='account_transactions' AND type IN ('index','trigger') AND sql IS NOT NULL").all() as {sql:string}[]
    db.exec('PRAGMA foreign_keys=OFF')
    try{transaction(()=>{
      db.exec(ledgerSchema.sql.replace(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["`]?account_transactions["`]?/i,'CREATE TABLE account_transactions_company_new').replace(/UNIQUE\(source_type,source_id,transaction_type\)/,'UNIQUE(company,source_type,source_id,transaction_type)'))
      db.exec('INSERT INTO account_transactions_company_new SELECT * FROM account_transactions')
      db.exec('DROP TABLE account_transactions')
      db.exec('ALTER TABLE account_transactions_company_new RENAME TO account_transactions')
      for(const object of objects)db.exec(object.sql)
      if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Company ledger migration failed')
    })}finally{db.exec('PRAGMA foreign_keys=ON')}
  }
  db.exec('CREATE INDEX IF NOT EXISTS account_transactions_company_customer_idx ON account_transactions(company,customer_id,transaction_date,id)')
  db.exec(`CREATE TABLE IF NOT EXISTS quotes(
    id INTEGER PRIMARY KEY AUTOINCREMENT,number TEXT UNIQUE,
    company TEXT NOT NULL CHECK(company IN ('CELMAK','CELPA')),
    customer_id INTEGER NOT NULL REFERENCES customers(id),order_kind TEXT NOT NULL,
    owner_id INTEGER NOT NULL REFERENCES users(id),current_revision INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'DRAFT',converted_sale_id INTEGER UNIQUE REFERENCES sales(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS quote_revisions(
    id INTEGER PRIMARY KEY AUTOINCREMENT,quote_id INTEGER NOT NULL REFERENCES quotes(id),
    revision INTEGER NOT NULL,payload_json TEXT NOT NULL,created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(quote_id,revision)
  );
  CREATE TABLE IF NOT EXISTS quote_events(
    id INTEGER PRIMARY KEY AUTOINCREMENT,quote_id INTEGER NOT NULL REFERENCES quotes(id),revision INTEGER NOT NULL,
    status TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TRIGGER IF NOT EXISTS quote_revision_no_update BEFORE UPDATE ON quote_revisions BEGIN SELECT RAISE(ABORT,'Teklif sürümleri değiştirilemez');END;
  CREATE TRIGGER IF NOT EXISTS quote_revision_no_delete BEFORE DELETE ON quote_revisions BEGIN SELECT RAISE(ABORT,'Teklif sürümleri silinemez');END;`)
  addColumn('products','technical_json','TEXT')
  addColumn('products','technical_version','INTEGER NOT NULL DEFAULT 0')
  db.exec(`CREATE TABLE IF NOT EXISTS product_photos(
    id INTEGER PRIMARY KEY AUTOINCREMENT,product_id INTEGER NOT NULL REFERENCES products(id),
    mime TEXT NOT NULL,data BLOB NOT NULL,hash TEXT NOT NULL,caption TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,is_primary INTEGER NOT NULL DEFAULT 0,created_by INTEGER REFERENCES users(id),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(product_id,hash)
  );
  CREATE TRIGGER IF NOT EXISTS product_photo_content_immutable BEFORE UPDATE OF data,mime,product_id,hash ON product_photos BEGIN SELECT RAISE(ABORT,'Görsel içeriği değiştirilemez');END;
  CREATE TABLE IF NOT EXISTS export_profiles(company TEXT PRIMARY KEY,version INTEGER NOT NULL,data_json TEXT NOT NULL,updated_by INTEGER REFERENCES users(id),updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS export_templates(company TEXT NOT NULL,type TEXT NOT NULL,version INTEGER NOT NULL,data_json TEXT NOT NULL,updated_by INTEGER REFERENCES users(id),PRIMARY KEY(company,type));
  CREATE TABLE IF NOT EXISTS export_files(
    id INTEGER PRIMARY KEY AUTOINCREMENT,number TEXT UNIQUE,company TEXT NOT NULL CHECK(company IN ('CELMAK','CELPA')),
    customer_id INTEGER NOT NULL REFERENCES customers(id),currency TEXT NOT NULL,title TEXT NOT NULL,
    owner_id INTEGER NOT NULL REFERENCES users(id),quote_id INTEGER REFERENCES quotes(id),quote_revision INTEGER,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS export_file_sales(file_id INTEGER NOT NULL REFERENCES export_files(id),sale_id INTEGER NOT NULL REFERENCES sales(id),PRIMARY KEY(file_id,sale_id));
  CREATE TABLE IF NOT EXISTS export_documents(
    id INTEGER PRIMARY KEY AUTOINCREMENT,file_id INTEGER NOT NULL REFERENCES export_files(id),company TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('PROFORMA','INVOICE','PACKING')),number TEXT NOT NULL,current_revision INTEGER NOT NULL DEFAULT 1,
    issued_revision INTEGER,status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','ISSUED','CANCELLED')),updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company,type,number)
  );
  CREATE TABLE IF NOT EXISTS export_document_revisions(
    id INTEGER PRIMARY KEY AUTOINCREMENT,document_id INTEGER NOT NULL REFERENCES export_documents(id),revision INTEGER NOT NULL,
    payload_json TEXT NOT NULL,html TEXT NOT NULL,created_by INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(document_id,revision)
  );
  CREATE TABLE IF NOT EXISTS export_document_events(
    id INTEGER PRIMARY KEY AUTOINCREMENT,document_id INTEGER NOT NULL REFERENCES export_documents(id),revision INTEGER NOT NULL,
    action TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS export_allocations(
    document_id INTEGER NOT NULL REFERENCES export_documents(id),kind TEXT NOT NULL,source_id INTEGER NOT NULL,quantity REAL NOT NULL CHECK(quantity>0),
    PRIMARY KEY(document_id,kind,source_id)
  );
  CREATE INDEX IF NOT EXISTS export_file_company_customer ON export_files(company,customer_id);
  CREATE INDEX IF NOT EXISTS export_allocation_source ON export_allocations(kind,source_id);
  CREATE TRIGGER IF NOT EXISTS export_revision_no_update BEFORE UPDATE ON export_document_revisions BEGIN SELECT RAISE(ABORT,'Belge sürümleri değiştirilemez');END;
  CREATE TRIGGER IF NOT EXISTS export_revision_no_delete BEFORE DELETE ON export_document_revisions BEGIN SELECT RAISE(ABORT,'Belge sürümleri silinemez');END;
  `)
  // Issued documents reserve their source records. Cancel the document first before changing those records.
  db.exec(`
  DROP TRIGGER IF EXISTS export_protect_sale_item_update;
  CREATE TRIGGER IF NOT EXISTS export_protect_sale_item_update BEFORE UPDATE ON sale_items
  WHEN (NEW.quantity<>OLD.quantity OR NEW.unit_price<>OLD.unit_price OR NEW.product_id<>OLD.product_id OR NEW.vat_rate<>OLD.vat_rate OR NEW.line_total<>OLD.line_total OR NEW.trailer_config_json IS NOT OLD.trailer_config_json) AND EXISTS(SELECT 1 FROM export_allocations a JOIN export_documents d ON d.id=a.document_id WHERE d.status='ISSUED' AND ((a.kind='INVOICE' AND a.source_id=OLD.id) OR (a.kind='PACKING' AND EXISTS(SELECT 1 FROM shipment_items hi WHERE hi.id=a.source_id AND hi.sale_item_id=OLD.id))))
  BEGIN SELECT RAISE(ABORT,'Kalem kesinleşmiş ihracat belgesine bağlı. Önce ilgili belgeyi iptal edin.');END;
  CREATE TRIGGER IF NOT EXISTS export_protect_sale_item_delete BEFORE DELETE ON sale_items
  WHEN EXISTS(SELECT 1 FROM export_allocations a JOIN export_documents d ON d.id=a.document_id WHERE d.status='ISSUED' AND ((a.kind='INVOICE' AND a.source_id=OLD.id) OR (a.kind='PACKING' AND EXISTS(SELECT 1 FROM shipment_items hi WHERE hi.id=a.source_id AND hi.sale_item_id=OLD.id))))
  BEGIN SELECT RAISE(ABORT,'Kalem kesinleşmiş ihracat belgesine bağlı. Önce ilgili belgeyi iptal edin.');END;
  CREATE TRIGGER IF NOT EXISTS export_protect_return BEFORE INSERT ON sale_return_items
  WHEN EXISTS(SELECT 1 FROM export_allocations a JOIN export_documents d ON d.id=a.document_id WHERE d.status='ISSUED' AND ((a.kind='INVOICE' AND a.source_id=NEW.sale_item_id) OR (a.kind='PACKING' AND EXISTS(SELECT 1 FROM shipment_items hi WHERE hi.id=a.source_id AND hi.sale_item_id=NEW.sale_item_id))))
  BEGIN SELECT RAISE(ABORT,'İade kalemi kesinleşmiş ihracat belgesine bağlı. Önce ilgili belgeyi iptal edin.');END;
  CREATE TRIGGER IF NOT EXISTS export_protect_shipment_cancel BEFORE UPDATE OF status ON shipments
  WHEN NEW.status='CANCELLED' AND EXISTS(SELECT 1 FROM export_allocations a JOIN export_documents d ON d.id=a.document_id JOIN shipment_items hi ON hi.id=a.source_id WHERE d.status='ISSUED' AND a.kind='PACKING' AND hi.shipment_id=OLD.id)
  BEGIN SELECT RAISE(ABORT,'Sevkiyat kesinleşmiş packing list belgesine bağlı. Önce belgeyi iptal edin.');END;
  CREATE TRIGGER IF NOT EXISTS export_protect_sale_cancel BEFORE UPDATE OF status ON sales
  WHEN NEW.status='CANCELLED' AND EXISTS(SELECT 1 FROM export_allocations a JOIN export_documents d ON d.id=a.document_id WHERE d.status='ISSUED' AND ((a.kind='INVOICE' AND EXISTS(SELECT 1 FROM sale_items si WHERE si.id=a.source_id AND si.sale_id=OLD.id)) OR (a.kind='PACKING' AND EXISTS(SELECT 1 FROM shipment_items hi JOIN sale_items si ON si.id=hi.sale_item_id WHERE hi.id=a.source_id AND si.sale_id=OLD.id))))
  BEGIN SELECT RAISE(ABORT,'Sipariş kesinleşmiş ihracat belgesine bağlı. Önce ilgili belgeyi iptal edin.');END;
  `)
  addColumn('sales','issuer_snapshot','TEXT')
  addColumn('sales','source_quote_id','INTEGER REFERENCES quotes(id)')
  addColumn('sales','source_quote_revision','INTEGER')
  // Rebuild CHECK constraints without changing IDs or dependent foreign keys.
  for (const table of ['payment_schedules', 'receipts']) {
    const schema = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(table) as { sql: string }
    if (schema.sql.includes("'CREDIT_CARD'") && (table !== 'payment_schedules' || schema.sql.includes("'OPEN_ACCOUNT'"))) continue
    const schemaObjects = db.prepare("SELECT sql FROM sqlite_master WHERE type IN ('index','trigger') AND tbl_name=? AND sql IS NOT NULL").all(table) as { sql: string }[]
    db.exec('PRAGMA foreign_keys=OFF')
    try {
      transaction(() => {
        const replacement = schema.sql.replace(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["`]?\w+["`]?/i, `CREATE TABLE ${table}_new`).replace("'CASH'", schema.sql.includes("'CREDIT_CARD'") ? "'CASH'" : "'CASH','CREDIT_CARD'")
        const updatedReplacement = table === "payment_schedules" && !replacement.includes("'OPEN_ACCOUNT'") ? replacement.replace("'BANK_TRANSFER'", "'BANK_TRANSFER','OPEN_ACCOUNT'") : replacement
        db.exec(updatedReplacement)
        db.exec(`INSERT INTO ${table}_new SELECT * FROM ${table}`)
        db.exec(`DROP TABLE ${table}`)
        db.exec(`ALTER TABLE ${table}_new RENAME TO ${table}`)
        for (const schemaObject of schemaObjects) db.exec(schemaObject.sql)
        if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Payment migration foreign key failure')
      })
    } finally { db.exec('PRAGMA foreign_keys=ON') }
  }
  db.exec(`UPDATE sales SET approval_required=CASE WHEN status='PENDING_APPROVAL' OR EXISTS(SELECT 1 FROM approvals a WHERE a.entity_type='SALE' AND a.entity_id=sales.id) THEN 1 WHEN status IN ('DRAFT','REVISION_REQUESTED') AND order_kind='MACHINE' THEN 1 WHEN order_kind='SPARE_PART' OR EXISTS(SELECT 1 FROM customers c WHERE c.id=sales.customer_id AND c.is_foreign=1) THEN 0 ELSE 1 END WHERE approval_required IS NULL`)
  applyDomesticPartsAccountPolicy()
}

/** Apply the requested account policy without touching commercial records or passwords. */
export function applyDomesticPartsAccountPolicy(){
 const before=db.prepare("SELECT id,name,email,role,market_access marketAccess,responsibility_scope responsibilityScope FROM users WHERE lower(trim(email))='busra@celmak.com'").get();
 if(!before||before.role==='SALES'&&before.marketAccess==='DOMESTIC'&&before.responsibilityScope==='SPARE_PART')return;
 transaction(()=>{
  db.prepare("UPDATE users SET role='SALES',market_access='DOMESTIC',responsibility_scope='SPARE_PART' WHERE id=?").run(before.id);
  db.prepare("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL").run(before.id);
  audit(null,'USER_SCOPE_RESTRICTED','user',Number(before.id),before,{role:'SALES',marketAccess:'DOMESTIC',responsibilityScope:'SPARE_PART',reason:'Büşra hesabı kullanıcı talebiyle yalnızca yurt içi yedek parça sorumluluğuna alındı.'},undefined,'busra-domestic-parts-policy');
 });
}

function addColumn(table: string, column: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  if (!columns.some(item => item.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

export function renameAdminEmail() {
  transaction(() => {
    const previous=db.prepare("SELECT id FROM users WHERE lower(trim(email))='ayse@celmak.com'").get() as {id:number}|undefined;
    const existing=db.prepare("SELECT id FROM users WHERE lower(trim(email))='cigdem@celmak.com'").get() as {id:number}|undefined;
    if(previous){
      if(existing&&existing.id!==previous.id)throw new Error('E-posta değiştirilemedi: cigdem@celmak.com başka bir hesaba ait. Hesaplar birleştirilmedi.');
      db.prepare("UPDATE users SET email='cigdem@celmak.com' WHERE id=?").run(previous.id);
    }
    const account=db.prepare("SELECT id,name FROM users WHERE lower(trim(email))='cigdem@celmak.com'").get() as {id:number;name:string}|undefined;
    // Correct the former seeded identity once; do not overwrite subsequent intentional profile edits.
    if(account&&['ayşe arslan','ayse arslan'].includes(account.name.trim().toLocaleLowerCase('tr'))){
      db.prepare('UPDATE users SET name=? WHERE id=?').run('Çiğdem Çelik',account.id);
      audit(null,'USER_DISPLAY_NAME_CHANGED','user',account.id,{name:account.name},{name:'Çiğdem Çelik',email:'cigdem@celmak.com',reason:'Hesabın görünen adı kullanıcı talebiyle düzeltildi.'},undefined,'cigdem-display-name-correction');
    }
  });
}

export function seed() {
  renameAdminEmail();
  const count = Number((db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number }).count)
  if(count===0 && process.env.NODE_ENV==='production' && (!process.env.BOOTSTRAP_PASSWORD || process.env.BOOTSTRAP_PASSWORD.length<12)) throw new Error('İlk üretim kurulumu için en az 12 karakter BOOTSTRAP_PASSWORD tanımlanmalıdır.')
  db.prepare("INSERT OR IGNORE INTO users (id,name,role,email,active) VALUES (5,'Çiğdem Çelik','ADMIN','cigdem@celmak.com',1)").run()
  db.prepare('INSERT OR IGNORE INTO system_settings (key,value) VALUES (?,?)').run('inventory.source', 'LOCAL')
  db.prepare('INSERT OR IGNORE INTO system_settings (key,value) VALUES (?,?)').run('customer.codeMode', 'AUTO')
  db.prepare('INSERT OR IGNORE INTO system_settings (key,value) VALUES (?,?)').run('edocument.provider', 'NOT_CONFIGURED')
  if(process.env.NODE_ENV!=='production')db.prepare('INSERT OR IGNORE INTO exchange_rates (currency,rate_date,rate,source) VALUES (?,?,?,?)').run('USD', '2026-08-24', 41.25, 'DEMO')
  if(process.env.NODE_ENV!=='production')db.prepare('INSERT OR IGNORE INTO exchange_rates (currency,rate_date,rate,source) VALUES (?,?,?,?)').run('EUR', '2026-08-24', 48.10, 'DEMO')
  db.prepare("UPDATE approvals SET assigned_to=5 WHERE status='PENDING' AND requested_by=assigned_to AND requested_by<>5").run()
  // Replace only the original demo catalog; preserve product IDs and order links.
  transaction(() => {
    const renameDemo = db.prepare("UPDATE products SET code=?,name=?,unit='Adet' WHERE code=? AND name=? AND inventory_source='LOCAL' AND part_category='MACHINE' AND NOT EXISTS (SELECT 1 FROM products WHERE code=?)")
    renameDemo.run('CLM-TMB-165', '165 Tamburlu Çayır Biçme Makinası', 'CLM-MTR-100', 'Endüstriyel Motor 100', 'CLM-TMB-165')
    renameDemo.run('CLM-SLJ-003', '3 Sıralı Silaj Makinası', 'CLM-PMP-220', 'Santrifüj Pompa 220', 'CLM-SLJ-003')
    renameDemo.run('CLM-KLT-001', 'Kültivatör', 'CLM-VLF-050', 'Paslanmaz Vana 50', 'CLM-KLT-001')
    renameDemo.run('CLM-RMK-001', 'Römork', 'CLM-SRV-001', 'Kurulum ve Devreye Alma', 'CLM-RMK-001')
  })
  transaction(() => {seedMachineCatalog();importCatalogPhotos(db)})
  transaction(() => retireDemoSpareParts(db))
  if (count > 0) { ensureSecurityAndLedger(); return }

  transaction(() => {
    const addUser = db.prepare('INSERT INTO users (id, name, role, email) VALUES (?, ?, ?, ?)')
    addUser.run(1, 'Selin Yılmaz', 'SALES', 'selin@celmak.com')
    addUser.run(2, 'Mehmet Kaya', 'ADMIN', 'mehmet@celmak.com')
    addUser.run(3, 'Zeynep Demir', 'ACCOUNTING', 'zeynep@celmak.com')
    addUser.run(4, 'Ali Çetin', 'SHIPPING', 'ali@celmak.com')

    if(process.env.NODE_ENV!=='production'){
    const addCustomer = db.prepare(`INSERT INTO customers
      (code, name, tax_number, phone, email, city, payment_term_days, risk_limit, balance)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    addCustomer.run('MUS-000101', 'Atlas Makine A.Ş.', '1234567890', '0212 555 14 20', 'satinalma@atlas.com', 'İstanbul', 60, 1500000, 420000)
    addCustomer.run('MUS-000102', 'Nova Endüstri Ltd.', '9876543210', '0224 555 22 10', 'finans@nova.com', 'Bursa', 30, 750000, 185000)
    addCustomer.run('MUS-000103', 'Anadolu Pompa Sanayi', '4567891230', '0312 555 31 40', 'bilgi@anadolupompa.com', 'Ankara', 45, 900000, 0)

    const addProduct = db.prepare(`INSERT INTO products
      (code, name, unit, unit_price, minimum_price, vat_rate, stock_quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    addProduct.run('CLM-TMB-165', '165 Tamburlu Çayır Biçme Makinası', 'Adet', 52000, 48000, 20, 42)
    addProduct.run('CLM-SLJ-003', '3 Sıralı Silaj Makinası', 'Adet', 28500, 26000, 20, 68)
    addProduct.run('CLM-KLT-001', 'Kültivatör', 'Adet', 4750, 4200, 20, 240)
    addProduct.run('CLM-RMK-001', 'Römork', 'Adet', 18000, 15000, 20, 999)
    }

  })
  ensureSecurityAndLedger()
  if(process.env.NODE_ENV==='production')db.prepare('UPDATE users SET must_change_password=1').run()
}

function seedMachineCatalog() {


  // İlk demo ana mamulleri geçmiş siparişlerde korunur, yeni sipariş seçicisinde gösterilmez.
  db.prepare("UPDATE products SET active=0 WHERE code IN ('CLM-TMB-165','CLM-SLJ-003','CLM-KLT-001','CLM-RMK-001') AND catalog_source IS NULL").run()
  const upsert = db.prepare(`INSERT INTO products
    (code,name,unit,unit_price,minimum_price,vat_rate,stock_quantity,active,inventory_source,part_category,product_group,product_subgroup,manufacturer_model,manual_price,stock_tracking,catalog_source)
    VALUES (?,?, 'Adet',0,0,10,0,1,'LOCAL','MACHINE',?,?,?,1,0,'PRICE_LIST_2026_07_22')
    ON CONFLICT(code) DO UPDATE SET
      name=excluded.name,
      unit='Adet',
      vat_rate=10,
      active=1,
      part_category='MACHINE',
      product_group=excluded.product_group,
      product_subgroup=excluded.product_subgroup,
      manufacturer_model=excluded.manufacturer_model,
      manual_price=1,
      stock_tracking=0,
      catalog_source=excluded.catalog_source`)
  machineCatalog.forEach((item, index) => {
    const internalCode = `KAT-2026-${String(index + 1).padStart(4, '0')}`
    const isTrailer = item.group.includes('Römork')
    upsert.run(internalCode, item.name, isTrailer ? 'Römorklar' : item.group, isTrailer ? item.group : null, item.model ?? null)
  })
  db.prepare(`INSERT INTO products(code,name,unit,unit_price,minimum_price,vat_rate,stock_quantity,active,part_category,product_group,product_subgroup,manufacturer_model,manual_price,stock_tracking,catalog_source,export_config_only)
    VALUES ('EXP-TRAILER-POOL-20T','20 ton havuz kasa tandem römork','Adet',0,0,0,0,1,'MACHINE','Römorklar','Havuz Kasa Römorklar','20 t havuz kasa tandem',1,0,'TRAILER_OPTIONS_2026',1) ON CONFLICT(code) DO NOTHING`).run()
}

function ensureSecurityAndLedger(){
  const users=db.prepare('SELECT id FROM users WHERE password_hash IS NULL').all() as {id:number}[]
  for(const user of users){const salt=randomBytes(16).toString('hex');const hash=scryptSync(process.env.NODE_ENV==='production' ? process.env.BOOTSTRAP_PASSWORD || randomBytes(32).toString('base64url') : 'Celmak!2026',salt,64).toString('hex');db.prepare("UPDATE users SET password_hash=?,password_changed_at=CURRENT_TIMESTAMP WHERE id=?").run(`${salt}:${hash}`,user.id)}
  if(process.env.NODE_ENV==='production') {
    const rows=db.prepare('SELECT id,password_hash FROM users WHERE password_hash IS NOT NULL').all() as {id:number;password_hash:string}[]
    for(const user of rows){const [salt,hash]=user.password_hash.split(':');if(hash===scryptSync('Celmak!2026',salt,64).toString('hex'))db.prepare('UPDATE users SET must_change_password=1 WHERE id=?').run(user.id)}
  }
  const ledgerCount=Number((db.prepare('SELECT COUNT(*) count FROM account_transactions').get() as {count:number}).count)
  if(ledgerCount===0)transaction(()=>{
    const customers=db.prepare('SELECT id,balance FROM customers').all() as {id:number;balance:number}[]
    const add=db.prepare(`INSERT INTO account_transactions (customer_id,transaction_type,transaction_date,description,debit,credit,currency,foreign_amount,exchange_rate,source_type,source_id,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    for(const c of customers)if(c.balance>0)add.run(c.id,'OPENING_BALANCE','2026-08-24','Açılış bakiyesi',c.balance,0,'TRY',c.balance,1,'OPENING',c.id,2)
    const sales=db.prepare("SELECT id,customer_id,number,grand_total,down_payment,currency,exchange_rate,created_by FROM sales WHERE status IN ('APPROVED','COMPLETED')").all() as {id:number;customer_id:number;number:string;grand_total:number;down_payment:number;currency:string;exchange_rate:number;created_by:number}[]
    for(const s of sales){const debit=s.grand_total*s.exchange_rate;add.run(s.customer_id,'SALE','2026-08-24',`${s.number} satış borcu`,debit,0,s.currency,s.grand_total,s.exchange_rate,'SALE',s.id,s.created_by);let credit=0;if(s.down_payment>0){credit=s.down_payment*s.exchange_rate;add.run(s.customer_id,'DOWN_PAYMENT','2026-08-24',`${s.number} peşinat`,0,credit,s.currency,s.down_payment,s.exchange_rate,'DOWN_PAYMENT',s.id,s.created_by)}db.prepare('UPDATE customers SET balance=balance+? WHERE id=?').run(debit-credit,s.customer_id)}
  })
}

export function audit(actorId: number|null, action: string, entityType: string, entityId: string | number, oldValue: unknown, newValue: unknown, ip: string | undefined, correlationId: string, actorIdentity?:{name:string;email:string}) {
  const context=changeContext.getStore();
  const actor=actorIdentity??db.prepare("SELECT name,email FROM users WHERE id=?").get(actorId) as {name:string;email:string}|undefined;
  db.prepare(`INSERT INTO audit_logs
    (actor_id, action, entity_type, entity_id, old_value, new_value, ip_address, correlation_id, actor_name, actor_email, change_reason, change_confirmed, record_company)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` )
    .run(actorId, action, entityType, String(entityId), oldValue ? JSON.stringify(oldValue) : null, newValue ? JSON.stringify(newValue) : null, ip ?? null, correlationId, actor?.name??null, actor?.email??null, context?.reason??null, context?.confirmed?1:0, currentCompany())
}

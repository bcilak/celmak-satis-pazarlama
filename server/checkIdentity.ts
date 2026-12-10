import type { DatabaseSync } from "node:sqlite";
const registered = new WeakSet<DatabaseSync>();
export function duplicateCheck(
  db: DatabaseSync,
  input: { issuer: string; bankName: string; serialNumber: string },
  excludeId = 0,
) {
  if (!registered.has(db)) {
    db.function("check_party_key", { deterministic: true }, (value) =>
      String(value ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .toLocaleLowerCase("tr-TR"),
    );
    db.function("check_serial_key", { deterministic: true }, (value) =>
      String(value ?? "")
        .trim()
        .replace(/\s+/g, "")
        .toUpperCase(),
    );
    registered.add(db);
  }
  return db
    .prepare(
      `SELECT id,number FROM negotiable_instruments WHERE instrument_type='CHECK' AND id<>?
    AND check_serial_key(serial_number)=check_serial_key(?) AND check_party_key(bank_name)=check_party_key(?) AND check_party_key(issuer)=check_party_key(?)`,
    )
    .get(excludeId, input.serialNumber, input.bankName, input.issuer);
}

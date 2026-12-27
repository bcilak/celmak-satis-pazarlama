import { db } from "./database.ts";
import { emptyProfile, type ExportProfile } from "../src/exportTypes.ts";
export function exportProfile(): { version: number; data: ExportProfile } {
  const row = db
    .prepare(
      "SELECT version,data_json FROM export_profiles WHERE company=current_company()",
    )
    .get();
  return {
    version: Number(row?.version || 0),
    data: row ? JSON.parse(String(row.data_json)) : emptyProfile(),
  };
}

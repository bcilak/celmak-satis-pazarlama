import type { DatabaseSync } from "node:sqlite";

export function parseTcmbRates(xml: string, today: string) {
  const raw = xml.match(
    /<Tarih_Date\b[^>]*\bDate=["'](\d{2})\/(\d{2})\/(\d{4})["']/,
  );
  if (!raw) throw new Error("TCMB yayın tarihi bulunamadı.");
  const rateDate = `${raw[3]}-${raw[1]}-${raw[2]}`;
  const date = new Date(rateDate + "T12:00:00Z");
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== rateDate ||
    rateDate > today
  )
    throw new Error("TCMB yayın tarihi geçersiz.");
  const rates = ["USD", "EUR"].map((currency) => {
    const block = xml.match(
      new RegExp(
        `<Currency\\b[^>]*CurrencyCode=["']${currency}["'][\\s\\S]*?<\\/Currency>`,
      ),
    )?.[0];
    const rate = Number(
      block?.match(/<ForexSelling>\s*([0-9.]+)\s*<\/ForexSelling>/)?.[1],
    );
    const unit = Number(block?.match(/<Unit>\s*(\d+)\s*<\/Unit>/)?.[1]);
    if (
      !Number.isFinite(rate) ||
      rate <= 0 ||
      rate > 1e12 ||
      !Number.isSafeInteger(unit) ||
      unit <= 0
    )
      throw new Error(`${currency} kuru geçersiz veya eksik.`);
    return { currency, rate: rate / unit };
  });
  return { rateDate, rates };
}

export function latestExchangeRates(db: DatabaseSync) {
  return db
    .prepare(
      `SELECT currency,rate_date rateDate,rate,source FROM exchange_rates e
    WHERE id=(SELECT id FROM exchange_rates newer WHERE newer.currency=e.currency ORDER BY newer.rate_date DESC,CASE newer.source WHEN 'TCMB' THEN 0 ELSE 1 END,newer.id DESC LIMIT 1) ORDER BY currency`,
    )
    .all();
}

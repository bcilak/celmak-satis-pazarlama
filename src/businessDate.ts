/** Business dates use Turkey's calendar even when the device uses another time zone. */
export function businessToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Calendar arithmetic independent of the device's timezone and daylight saving. */
export function addBusinessDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  if (
    !Number.isInteger(days) ||
    Number.isNaN(value.getTime()) ||
    value.toISOString().slice(0, 10) !== date
  )
    throw new Error("Geçersiz tarih veya gün sayısı.");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

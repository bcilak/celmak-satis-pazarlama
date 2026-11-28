/** Business dates use Turkey's calendar even when the device uses another time zone. */
export function businessToday(now:Date=new Date()):string {
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}

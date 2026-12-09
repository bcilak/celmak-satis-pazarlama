/** Eski dönem evrakı kaydedildikten sonraki cari bakiyesi (TL, + borç / − avans). */
export function legacyBalanceAfter(balance: number, tryAmount: number, effect: "INCLUDED_IN_OPENING" | "REDUCE_BALANCE") {
  return Number((effect === "REDUCE_BALANCE" ? balance - Math.max(0, tryAmount) : balance).toFixed(2));
}

/** Cari bakiyesinin kısa okunuşu: pozitif borç, negatif avans. */
export function legacyBalanceText(balance: number, format: (value: number) => string) {
  if (balance > 0.005) return `${format(balance)} borç`;
  if (balance < -0.005) return `${format(-balance)} avans`;
  return "bakiye yok";
}

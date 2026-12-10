const labels:Record<string,string>={
  SALE:"Sipariş borcu",SALE_AMENDMENT:"Sipariş revizyonu",SALE_RETURN:"Ürün iadesi",
  OPENING_BALANCE:"Açılış bakiyesi (devir)",OPENING_BALANCE_ADJUSTMENT:"Devir bakiyesi düzeltmesi",ADVANCE_ADJUSTMENT:"Avans bakiyesi düzeltmesi",LEGACY_INSTRUMENT:"Eski dönem evrakı · devirde düşülmüş",
  CARD_RECEIPT:"Kredi kartı tahsilatı",CASH_RECEIPT:"Nakit tahsilat",BANK_RECEIPT:"Havale / EFT tahsilatı",DOWN_PAYMENT:"Peşinat",RECEIPT_REVERSAL:"Tahsilat ters kaydı",
  INSTRUMENT_RECEIPT:"Çek / senet tahsilatı",INSTRUMENT_RECEIVED:"Çek / senet teslim alındı",INSTRUMENT_RECOVERED:"Evrak yeniden alındı / tahsil edildi",
  INSTRUMENT_REVERSED:"Evrak iade / iptal düzeltmesi",INSTRUMENT_BOUNCED:"Karşılıksız evrak · borç yeniden açıldı",
  INSTRUMENT_PAYMENT:"Ciro ile borç kapama / avans",INSTRUMENT_PAYMENT_REVERSED:"Ciro iadesi düzeltmesi",ENDORSEMENT_REVERSAL:"Ciro geri alındı",EXCHANGE_DIFFERENCE:"Kur farkı",
};
export function transactionTypeLabel(value:string):string{return labels[value]||"Diğer cari hareket";}

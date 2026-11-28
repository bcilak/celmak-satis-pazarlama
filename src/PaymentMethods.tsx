import { X } from "lucide-react";
import { paymentChoices } from "./paymentSelection";
export function PaymentMethods({ selected, onAdd, onRemove, openAccount, onOpenAccount, disabled = false }: {
  selected: string[]; onAdd: (type: string) => void; onRemove: (type: string) => void;
  openAccount?: boolean; onOpenAccount?: () => void; disabled?: boolean;
}) {
  return <div className="payment-methods">
    <p className="muted-note">Bir veya birden fazla yöntem seçin. Çarpıya basınca o yöntemin bütün tutar ve vade satırları kaldırılır.</p>
    <div className="payment-method-grid" role="group" aria-label="Ödeme yöntemleri">
      {paymentChoices.map(([type, label]) => <div className={selected.includes(type) ? "payment-method selected" : "payment-method"} key={type}>
        <button type="button" disabled={disabled} aria-pressed={selected.includes(type)} onClick={() => { if (!selected.includes(type)) onAdd(type); }}>{label}</button>
        {selected.includes(type) && <button type="button" className="payment-method-remove" aria-label={`${label} seçimini kaldır`} title={`${label} seçimini ve bilgilerini kaldır`} onClick={() => onRemove(type)}><X size={14}/></button>}
      </div>)}
      {onOpenAccount && <div className={openAccount ? "payment-method selected" : "payment-method"}><button type="button" aria-pressed={!!openAccount} onClick={onOpenAccount}>Evraksız (açık hesap) vadeli</button></div>}
    </div>
    {selected.length > 1 && <p className="info-note" role="status">Birden fazla ödeme yöntemi seçtiniz: {paymentChoices.filter(([type]) => selected.includes(type)).map(([,label]) => label).join(" + ")}. Her yöntemin tutarını ve tarihini kontrol edin.</p>}
  </div>;
}

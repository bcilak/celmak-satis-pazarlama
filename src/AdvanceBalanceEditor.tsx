import { useState, type FormEvent } from "react";
import { Pencil } from "lucide-react";
import { api } from "./api";
import { MoneyInput } from "./OrderTools";
import { money } from "./types";

export function AdvanceBalanceEditor({customerId,balance,onSaved}:{customerId:number;balance:number;onSaved:(message:string)=>void}) {
  const [open,setOpen]=useState(false);
  const [amount,setAmount]=useState(0);
  const [reason,setReason]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [base,setBase]=useState(balance);
  const save=async(e:FormEvent)=>{
    e.preventDefault();if(busy)return;
    const difference=Number((-amount-base).toFixed(2));
    const current=base>0?`${money(base)} cari borcu`:`${money(-base)} kullanılabilir avans`;
    if(!window.confirm(`Avans bakiyesini değiştirmek istediğinize emin misiniz?\n\nMevcut durum: ${current}\nYeni kullanılabilir avans: ${money(amount)}\nCari etkisi: ${money(Math.abs(difference))} ${difference>0?"borç":"alacak"} düzeltmesi\nNeden: ${reason}\n\nBu işlem gerçek cari bakiyesini değiştirir ve işlem geçmişine kaydedilir.`))return;
    setBusy(true);setError("");
    try{const result=await api<{message:string}>(`/customers/${customerId}/advance-balance`,{method:"PUT",confirmationHandled:true,body:JSON.stringify({amount,expectedBalance:base,reason})});setOpen(false);onSaved(result.message);}
    catch(e){setError(e instanceof Error?e.message:"Kaydedilemedi.");}finally{setBusy(false);}
  };
  if(!open)return <button type="button" className="mini-btn" onClick={()=>{setBase(balance);setAmount(Math.max(0,-balance));setReason("");setError("");setOpen(true);}}><Pencil/>Avans bakiyesini düzenle</button>;
  return <form className="advance-edit" onSubmit={save}><h3>Avans bakiyesini düzenle</h3><p className="info-note">Gireceğiniz tutar eklenecek fark değil, yeni toplam kullanılabilir avanstır. Bu işlem para tahsilatı değildir. Gerçek ödeme geldiyse Tahsilatlar ekranından kaydedin. Mevcut kayıtlar korunur; fark cariye gerekçeli düzeltme olarak işlenir. <b>0 TL girerek mevcut avansı sıfırlayabilirsiniz.</b> Eski dönem devir kaydı ayrı olarak korunur.</p>{base>0&&<p className="error-box">Bu carinin {money(base)} borcu var. Avans oluşturmak için mevcut borcu da kapatan bir alacak düzeltmesi yapılacaktır.</p>}<div className="form-grid"><label className="field"><span>Yeni kullanılabilir avans · TL</span><MoneyInput required showZero currency="TRY" value={amount} onChange={setAmount}/></label><label className="field"><span>Düzeltme nedeni</span><input required minLength={3} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label></div>{error&&<p className="error-box" role="alert">{error}</p>}<div className="head-actions"><button type="button" className="mini-btn" disabled={busy} onClick={()=>setOpen(false)}>Vazgeç</button><button className="primary-btn" disabled={busy||amount<0||reason.trim().length<3||Math.abs(-amount-base)<0.01}>{busy?"Kaydediliyor…":"Değişikliği kaydet"}</button></div></form>;
}

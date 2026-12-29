import type {ExportPayload} from './exportTypes';
export function packingConsistencyIssues(p:ExportPayload){
 const issues:{label:string;target:string}[]=[];
 if(p.type!=='PACKING')return issues;
 const fmt=(n:number)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:6}).format(n);
 for(const i of p.items){
  const target='belge-teknik-'+i.key;
  if(i.netKg===null)issues.push({label:i.code+': birim net kg bilgisini tamamlayın.',target});
  if(i.netKg!==null&&i.grossKg!==null&&i.grossKg<i.netKg)issues.push({label:i.code+': birim brüt kg, birim net kg değerinden küçük olamaz.',target});
  if(i.quantity!==null){const assigned=p.packages.reduce((sum,g)=>sum+g.contents.filter(c=>c.lineKey===i.key).reduce((s,c)=>s+c.quantity,0),0);if(Math.abs(assigned-i.quantity)>1e-7)issues.push({label:i.code+': paketlere dağıtılan miktar ('+fmt(assigned)+'), gönderi miktarına ('+fmt(i.quantity)+') eşit olmalı.',target:'belge-paketler'});}
 }
 for(const g of p.packages){
  const target='belge-paket-'+g.key,name=g.label||'Paket grubu';
  if(!g.label.trim()||!g.contents.length)issues.push({label:name+': paket grubu adı ve ürün içeriğini tamamlayın.',target});
  if(g.netKg!==null&&g.grossKg!==null&&g.grossKg<g.netKg)issues.push({label:name+': toplam brüt kg, toplam net kg değerinden küçük olamaz.',target});
  const lines=g.contents.map(c=>({quantity:c.quantity,item:p.items.find(i=>i.key===c.lineKey)}));
  if(lines.some(c=>!c.item))issues.push({label:name+': paket içeriğinde belgede bulunmayan ürün var.',target});
  else if(lines.length&&g.netKg!==null&&lines.every(c=>c.item!.netKg!==null)){
   const expected=lines.reduce((sum,c)=>sum+c.quantity*c.item!.netKg!,0);
   if(Math.abs(expected-g.netKg)>0.02)issues.push({label:name+': paket net kg ('+fmt(g.netKg)+') ile içindeki ürünlerin hesaplanan net kg toplamı ('+fmt(expected)+') uyuşmuyor. Birim net kg, miktar ve paket net kg değerlerini kontrol edin.',target});
  }
 }
 return issues;
}

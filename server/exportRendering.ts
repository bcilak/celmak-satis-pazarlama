import { documentTotals, round } from "../src/exportCalculations.ts";
export { documentTotals } from "../src/exportCalculations.ts";
import type { ExportPayload, ExportFile } from "../src/exportTypes.ts";
import { foreignTermsEnglish } from "../src/foreignPayments.ts";
import { imageDataUri } from "./productTechnical.ts";
const e = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const num = (v: number | null | undefined) =>
  v == null
    ? "Not specified"
    : new Intl.NumberFormat("en-GB", { maximumFractionDigits: 6 }).format(v);
const money = (v: number, currency: string) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(v);
export function renderExportDocument(
  p: ExportPayload,
  file: ExportFile,
  revision: number,
) {
  const t = documentTotals(p);
  let imageBytes = 0;
  const photo = (id: number, alt: string) => {
    const uri = imageDataUri(id);
    imageBytes += uri.length;
    if (imageBytes > 12e6)
      throw new Error(
        "Belgedeki görseller çok büyük. Daha küçük görseller kullanın veya görsel sütununu kapatın.",
      );
    return uri ? `<img src="${uri}" alt="${e(alt)}">` : "";
  };
  const rows = p.items
    .map(
      (r, i) =>
        `<tr><td>${i + 1}</td>${p.template.showImages ? `<td>${r.photos[0] ? photo(r.photos[0].id, r.description) : ""}</td>` : ""}<td>${e(r.code)}</td><td>${e(r.description)}${p.template.bilingual && r.name !== r.description ? `<small>${e(r.name)}</small>` : ""}</td><td class="num">${num(r.quantity)} ${e(r.unit)}</td>${p.type === "PACKING" ? `<td class="num">${num(r.netKg)}</td><td class="num">${num(r.grossKg)}</td>` : `<td class="num">${r.unitPrice === null ? "Not specified" : money(r.unitPrice, file.currency)}</td><td class="num">${r.unitPrice === null || r.quantity === null ? "Not specified" : money(round(r.unitPrice * r.quantity), file.currency)}</td>`}${p.template.showHS ? `<td>${e(r.hsCode || "Not specified")}</td>` : ""}${p.template.showSerials ? `<td>${e(r.serials.join(", ") || "Not specified")}</td>` : ""}</tr>`,
    )
    .join("");
  const bank = p.issuer.banks.find((b) => b.id === p.bankId);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${e(p.documentNumber)}</title><style>
 @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font:11px Arial,sans-serif;color:#17212d;margin:0}header{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #c90030;padding-bottom:12px}h1{font-size:22px;margin:0 0 8px}h2{font-size:15px;margin:0 0 8px}h3{font-size:12px}p{margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}section{margin:16px 0}.parties{display:grid;grid-template-columns:1fr 1fr;gap:20px}table{width:100%;border-collapse:collapse;margin:12px 0;table-layout:auto}th,td{border:1px solid #b9c2cb;padding:6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f0f2f5}thead{display:table-header-group}tr{break-inside:avoid}.num{text-align:right;white-space:nowrap}small{display:block;color:#485568;margin-top:4px}img{width:95px;height:85px;object-fit:contain}.summary{margin-left:auto;width:40%;text-align:right}footer{border-top:1px solid #bbb;padding-top:10px;margin-top:20px}.metadata{max-width:45%;text-align:right}.note{padding:8px;background:#f4f6f8}main{max-width:1200px;margin:auto}@media screen{body{padding:20px;background:#fff}}
 </style></head><body><main><header><div><h2>${e(p.issuer.legalName || file.company)}</h2><p>${e(p.issuer.address)}</p><p>${e(p.issuer.tax)}</p><p>${e(p.issuer.registry ? `Registry: ${p.issuer.registry}` : "")} ${e(p.issuer.mersis ? `MERSIS: ${p.issuer.mersis}` : "")}</p><p>${e(p.issuer.email)} ${e(p.issuer.phone)}</p></div><div class="metadata"><h1>${e(p.template.title)}</h1><p>No: ${e(p.documentNumber)}</p><p>Date: ${e(p.date || "Not specified")}</p><p>Revision: ${revision}</p><p>Export file: ${e(file.number)}</p>${p.invoiceReference ? `<p>Invoice reference: ${e(p.invoiceReference)}</p>` : ""}</div></header>
 <section class="parties"><div><h3>Bill to</h3><p>${e(p.buyer.name)}</p><p>${e(p.buyer.address)}</p><p>${e(p.buyer.country)}</p><p>${e(p.buyer.tax)}</p><p>${e(p.buyer.email)} ${e(p.buyer.phone)}</p></div><div><h3>Contact / consignee</h3><p>${e(p.buyer.contact)}</p><p>${e(p.consignee)}</p></div></section>
 <table><thead><tr><th>No.</th>${p.template.showImages ? "<th>Photo</th>" : ""}<th>Code / Model</th><th>Description</th><th>Quantity / Unit</th>${p.type === "PACKING" ? "<th>Unit net kg</th><th>Reference unit gross kg</th>" : "<th>Unit price</th><th>Total price</th>"}${p.template.showHS ? "<th>HS / GTIP</th>" : ""}${p.template.showSerials ? "<th>Serial numbers</th>" : ""}</tr></thead><tbody>${rows}</tbody></table>
 <p>Quantities: ${Object.entries(t.quantities)
   .map(([u, q]) => num(q) + " " + e(u))
   .join(" · ")}</p>
 ${
   p.type !== "PACKING"
     ? `<div class="summary"><p>Subtotal: ${t.complete ? money(t.subtotal, file.currency) : "Incomplete quantities / prices"}</p><p>Freight: ${money(p.freight, file.currency)}</p><p>Insurance: ${money(p.insurance, file.currency)}</p><p>Discount: ${money(p.discount, file.currency)}</p><h3>Total: ${t.complete ? money(t.grandTotal, file.currency) : "Not finalized"}</h3></div>`
     : `<section><h3>Packing / number of packages</h3><table><thead><tr><th>Package group</th><th>Type</th><th>Count</th><th>Contents</th><th>Total net kg</th><th>Total gross kg</th><th>Dimensions cm</th></tr></thead><tbody>${p.packages
         .map(
           (g) =>
             `<tr><td>${e(g.label)}</td><td>${e(g.kind)}</td><td>${num(g.count)}</td><td>${g.contents
               .map((c) => {
                 const line = p.items.find((r) => r.key === c.lineKey);
                 return (
                   e(line?.code || "") +
                   " × " +
                   num(c.quantity) +
                   " " +
                   e(line?.unit || "")
                 );
               })
               .join(
                 "<br>",
               )}</td><td>${num(g.netKg)}</td><td>${num(g.grossKg)}</td><td>${[g.lengthCm, g.widthCm, g.heightCm].map(num).join(" × ")}</td></tr>`,
         )
         .join(
           "",
         )}</tbody></table><p>Total declared packages: ${num(t.packageCount)}</p><p>Product net weight: ${num(t.netKg)} kg</p><p>Total actual packed gross weight: ${num(t.grossKg)} kg</p><small>Package-group weights are totals for the group; they are not multiplied by the package count. Reference unit gross weights are not added again.</small></section>`
 }
 <section><h3>Terms / transport</h3><p>Payment: ${e(foreignTermsEnglish(p.paymentTerms))}</p><p>Delivery term: ${e(p.deliveryType)}</p><p>Named delivery place: ${e(p.deliveryPlace)}</p><p>Loading place: ${e(p.loadingPlace)}</p><p>Final destination: ${e(p.destination)}</p><p>Delivery / loading date: ${e(p.deliveryDate || "To be confirmed")}</p>${p.truckPlate ? `<p>Truck plate: ${e(p.truckPlate)}</p>` : ""}${p.containerNumber ? `<p>Container: ${e(p.containerNumber)}</p>` : ""}${p.sealNumber ? `<p>Seal: ${e(p.sealNumber)}</p>` : ""}</section>
 ${p.template.showBank && bank ? `<section><h3>Bank details</h3><p>Beneficiary: ${e(bank.beneficiary)}</p><p>${e(bank.bank)} / ${e(bank.branch)}</p><p>IBAN: ${e(bank.iban)}</p><p>SWIFT: ${e(bank.swift)}</p></section>` : ""}
 ${p.notes ? `<section class="note">${e(p.notes)}</section>` : ""}<footer><p>${e(p.template.footer)}</p></footer></main></body></html>`;
}

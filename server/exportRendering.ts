import {renderProvidedProforma} from './proformaRendering.ts';
export { documentTotals } from "../src/exportCalculations.ts";
import type { ExportPayload, ExportFile } from "../src/exportTypes.ts";
import { imageDataUri } from "./productTechnical.ts";
const e = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function renderExportDocument(
  p: ExportPayload,
  file: ExportFile,
  revision: number,
) {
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
  return renderProvidedProforma(p,file,revision,photo);
}

export type ArchivePhoto = { name: string; mime: string; blob: Blob };
/** Read only raster media from local Office ZIP files, never execute or extract paths. */
export async function archivePhotos(file: Blob): Promise<ArchivePhoto[]> {
  if (file.size > 40 * 1024 * 1024)
    throw new Error("Katalog dosyası en fazla 40 MB olabilir.");
  const buffer = await file.arrayBuffer(),
    v = new DataView(buffer),
    bytes = new Uint8Array(buffer),
    dec = new TextDecoder();
  let end = -1;
  for (let p = bytes.length - 22; p >= Math.max(0, bytes.length - 65557); p--)
    if (v.getUint32(p, true) === 0x06054b50) {
      end = p;
      break;
    }
  if (end < 0 || v.getUint16(end + 4, true) || v.getUint16(end + 6, true))
    throw new Error("Geçerli, tek parçalı XLSX veya DOCX dosyası seçin.");
  const count = v.getUint16(end + 10, true),
    offset = v.getUint32(end + 16, true),
    size = v.getUint32(end + 12, true);
  if (count > 10000 || offset + size > end)
    throw new Error("Katalog arşivi desteklenmiyor.");
  let at = offset,
    total = 0;
  const result: ArchivePhoto[] = [];
  for (let n = 0; n < count; n++) {
    if (at + 46 > buffer.byteLength || v.getUint32(at, true) !== 0x02014b50)
      throw new Error("Katalog arşivi bozuk.");
    const flags = v.getUint16(at + 8, true),
      method = v.getUint16(at + 10, true),
      compressed = v.getUint32(at + 20, true),
      rawSize = v.getUint32(at + 24, true),
      nl = v.getUint16(at + 28, true),
      extra = v.getUint16(at + 30, true),
      comment = v.getUint16(at + 32, true),
      local = v.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nl));
    at += 46 + nl + extra + comment;
    if (!/^(xl|word)\/media\/[^/]+\.(png|jpe?g|webp)$/i.test(name)) continue;
    if (
      flags & 1 ||
      ![0, 8].includes(method) ||
      rawSize > 2 * 1024 * 1024 ||
      compressed > 3 * 1024 * 1024
    )
      continue;
    if (result.length >= 150 || total + rawSize > 32 * 1024 * 1024)
      throw new Error(
        "Katalogda çok fazla görsel var. Daha küçük bir dosya seçin.",
      );
    if (local + 30 > offset || v.getUint32(local, true) !== 0x04034b50)
      throw new Error("Görsel kaydı bozuk.");
    const start =
      local +
      30 +
      v.getUint16(local + 26, true) +
      v.getUint16(local + 28, true);
    if (start + compressed > offset)
      throw new Error("Görsel sınırları geçersiz.");
    let data: Uint8Array<ArrayBuffer> = bytes.slice(start, start + compressed);
    if (method === 8) {
      const stream = new Blob([data])
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw")),
        reader = stream.getReader(),
        chunks: Uint8Array<ArrayBuffer>[] = [];
      let length = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          length += value.byteLength;
          if (length > 2 * 1024 * 1024 || length > rawSize)
            throw new Error("Görsel boyutu doğrulanamadı.");
          chunks.push(new Uint8Array(value));
        }
      } catch (e) {
        await reader.cancel();
        throw e;
      }
      data = new Uint8Array(length);
      let pos = 0;
      for (const chunk of chunks) {
        data.set(chunk, pos);
        pos += chunk.length;
      }
    }
    if (data.length !== rawSize)
      throw new Error("Görsel boyutu doğrulanamadı.");
    let mime = "";
    if (data[0] === 137 && data[1] === 80 && data[2] === 78 && data[3] === 71)
      mime = "image/png";
    else if (data[0] === 255 && data[1] === 216 && data[2] === 255)
      mime = "image/jpeg";
    else if (
      dec.decode(data.subarray(0, 4)) === "RIFF" &&
      dec.decode(data.subarray(8, 12)) === "WEBP"
    )
      mime = "image/webp";
    if (!mime) continue;
    total += data.length;
    result.push({ name, mime, blob: new Blob([data], { type: mime }) });
  }
  if (!result.length)
    throw new Error(
      "Dosyada uygun JPEG, PNG veya WebP görsel bulunamadı. 2 MB üzerindeki görseller atlanır.",
    );
  return result;
}

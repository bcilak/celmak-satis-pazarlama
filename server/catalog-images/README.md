# Kullanıcı tarafından sağlanan katalog görselleri

Kaynaklar: 22.07.2026 tarihli ÇELMAK ürün fiyat listesi XLSX ve Locat’r DISC MOWER 2026 DOCX teklif örneği. Kaynak belgeler kullanıcı tarafından yerel olarak sağlandı. Dosyaların içindeki özgün görüntüler çıkarıldı; yapay görsel kullanılmadı. Fiyatlar ve alıcı iletişim bilgileri bu pakete alınmadı.

`manifest.json`, kaynak dosyanın SHA-256 değerini, sayfa/satırını, özgün model ve medya adını, çıktı hash'ini, ürün model/ad/kategorisini ve varsa kırpma/dönüşümü kaydeder. 62 dosya, 110 ürün için 116 fotoğraf bağlantısı oluşturur. Ortak kullanılan görseller kaynak katalogdaki ortak kullanımla aynıdır. EMF görüntüler Windows GDI+ ile beyaz zeminli PNG'ye dönüştürüldü; SRDM 195 için kaynak kırpma yüzdeleri uygulandı.

Word teklifindeki altı ürün fotoğrafı birincil, Excel fotoğrafı ek görseldir. Sıkmalı/sıkmasız M225 ve M265 ayrı ürünlere bağlanır. Açık model yazımı eşlemeleri: E-FM300 → FM 300 ECO; DISC MB225 (kayışlı) → DISC M225 K; RWRF 310-4 (dört teker) → RWRF 310. Silaj römorku satırları açıklamadaki SİLAJ ayrımıyla bağlanır. Diğer modeller aynı model kodu, ürün adı ve kategoriyle eşleştirilir; benzer ürün adına göre tahmin yapılmaz.

Başlangıç aktarımı yalnızca eksik görselleri ekler. Kullanıcının kaldırdığı fotoğraf yeniden etkinleştirilmez ve seçtiği ana fotoğraf değiştirilmez. Ürün adları, fiyatları, birimleri, stokları, teknik değerleri ve hesap kayıtları değiştirilmez. Derlemede `scripts/copy-catalog-images.mjs` bu klasördeki gerekli dosyaları `dist-server/catalog-images` içine taşımadan kopyalar; Docker dağıtımı bu çıktıdan çalışır.

Özgül görsel eşleşmesi olmadığı için boş bırakılan modeller:

- FM 250 K
- FM 300 K
- FM 400 K
- FM 500 K
- FM 600 K
- FM 800 K
- FM 1000 K
- FM 1200 K
- FM 2000
- PRDM 165
- WPRDM 165
- PRDM 195
- RDM 300
- ÇE 6T2 3W
- ÇE 8T2 3W EURO

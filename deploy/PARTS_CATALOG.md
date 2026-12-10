# Yedek parça kataloğu ve şahıs alıcılar

Yönetici olarak **Yedek Parçalar → PDF yedek parça kataloglarını aktar → Katalogları ekle / eşleştir** yolunu kullanın. Yerel SQLite dosyası Git ile canlıya taşınmaz; canlı güncellemeden sonra aktarımı canlı ekranda çalıştırın. İşlem tekrar çalıştırılabilir; mevcut cari bakiyesi, stok, aktif/pasif durum ve sipariş fiyatları değişmez. Katalog referansları yenilenebilir; kullanıcı tarafından değiştirilmemiş ve henüz siparişte kullanılmamış üretilmiş adlar ayrıştırma düzeltmelerini alabilir. İşlemler denetim kaydına yazılır.

- 10 Aralık 2026'da paylaşılan iki PDF'den 1.520 farklı kod, 3.030 kaynak/makine/aksam kaydı çıkarıldı. Aynı kod birden fazla yerde kullanılabilir.
- Satış birim fiyatı her yeni parça satırında boş gelir; **KDV dahil** elle girilir. KDV oranı ayrıca kontrol edilir. Bayi ve perakende fiyatları belgede yazıldığı biçimde TL referansıdır; KDV durumu ve fiyat geçerlilik tarihi varsayılmaz. Dövizli siparişte de bu referanslar TL olarak etiketlidir; finansal hesap satış fiyatı ve işlem kurunu kullanır.
- PDF'deki `ADET`, montajda kullanılan adettir. Stok değildir; yeni katalog parçalarında stok takibi kapalıdır. Mevcut parçanın stok takibi korunur.
- `4 SIRALI` adlı belgenin iç başlıkları `3 SIRALI`dır. Bu kaynak **3 / 4 sıralı silaj (model doğrulanmalı)** altında gösterilir. Uyumluluk kod ön ekinden tahmin edilmez. Kod/ad ve fiyat çelişkileri kaynak sayfa bilgisiyle gösterilir; gerçek satış fiyatını etkilemez.
- Şahıs alıcı kaydı normal cari hesabına bağlanır. Aynı ad ve telefonla tekrar kayıt engellenir; kayıtlı alıcı araması kullanılmalıdır. Telefon ve adres başlangıçta isteğe bağlıdır. Şahıs siparişleri normal onay, vade, tahsilat ve sevkiyat akışını kullanır.
- Makine/aksam filtreleri sepetteki parçaları silmez. Aynı parça yeniden eklenirse miktarı artırılır. Farklı makinelerden parçalar tek siparişte bulunabilir.
- **Katalogda olmayan ürün ekle** ile ad, birim ve KDV seçilerek yalnızca siparişe özel satır oluşturulur. Satış fiyatı KDV dahil elle girilir. Bu kayıt genel kataloğa veya aynı formdaki parça bulucuya dahil edilmez; sipariş formu ve sevkiyat geçmişinde korunur.
- Eski 40 örnek parça artık otomatik oluşturulmaz. Güncelleme sonrası açılışta yalnızca örnek listedeki kod/ad ile birebir eşleşen yerel kayıtlar pasife alınır; kimlikler ve geçmiş hareketler korunur. Gerçek PDF parçaları ve kullanıcı tarafından farklı adla oluşturulmuş kayıtlar etkilenmez.

## Kaynak veriyi yeniden üretme

PyMuPDF kurulu bir Python ortamında `python scripts/extract-parts-catalog.py <komple.pdf> <4-sirali.pdf>` komutu `server/partsCatalogData.ts` dosyasını üretir. Üretilen veri ve görselden doğrulanan istisnalar sürüm kontrolündedir; büyük PDF dosyaları depoya dahil edilmez. İsim/fiyat ve model çelişkilerini kaynakla karşılaştırarak kontrol edin. Belgedeki kodsuz veya katalog dışında kalan bir parça için siparişin **Katalogda olmayan ürün ekle** alanı kullanılabilir.

Doğrulama: `npm run verify`. Katalog aktarımı, tekrar aktarım, kaynak yenileme, şahıs alıcı tekrar kontrolü, KDV dahil manuel fiyat, farklı makinelerden sipariş, kart onayı ve kısmi sevkiyat `tests/parts-catalog.mjs` ile sınanır.

# Bölge ve sipariş türü kapsamı

`market=ALL|DOMESTIC|FOREIGN` cari kartının güncel yurt içi/yurt dışı durumunu, `orderKind=ALL|MACHINE|SPARE_PART` gerçek siparişin türünü seçer. Gerçek/test kapsamı bağımsızdır. Sınıflandırma finansal kayıtları değiştirmez; sorgular güncel sınıflandırmayı kullanır. Geçmiş, pasif cari ve siparişe özel ürünler raporlarda korunur.

| Ekran | Bölge | Sipariş türü |
| --- | --- | --- |
| Ana sayfa | Siparişler ve genel cari alacağı | Sipariş listesi, bekleyen/onaylı satış tutarları |
| Siparişler, yedek parça siparişleri | Alıcının bölgesi | Kaydedilmiş sipariş türü |
| Ürün/sipariş raporu | Cari bazında | Ana mamul, parça, siparişe özel ürünler |
| Cari hesap ve sevkiyat hareketleri | Hareketin carisi | İlgili siparişe bağlanabilen hareketler |
| Sevkiyatlar, onaylar, çek/senetler, e-belgeler | Cari | Kaynak sipariş |
| İş merkezi ve genel arama | Cari | Siparişe bağlı görev/arama sonuçları |
| Tahsilatlar, avanslar, evraksız alacak | Cari | Genel cari hesabı; yapay ürün dağıtımı yapılmaz |
| Şüpheli alacak bilgi kayıtları | Bilgi kaydında elle seçilen bölge | Finansal sipariş bağlantısı yok |

- Genel cari bakiyesi, carinin tüm ürün türlerini kapsar. Tür filtresinde listelenen hareket toplamı ile karıştırılmaması için ekranda açıklanır. Siparişe bağlanmamış avans/devirler yalnızca tüm türler görünümündeki hareket toplamında yer alır.
- Cari hesabına bağlı olmayan eski şüpheli alacak bilgi kayıtları `UNSPECIFIED` olarak kalır. Bölge firma adından tahmin edilmez; kayıt düzenlenerek seçilebilir. Bu alan muhasebeye kayıt yapmaz.
- Adet, kg, takım gibi miktarlar ayrı birim toplamlarıyla gösterilir. Net rapor tutarı TL karşılığıdır ve iadeler düşülür. Teslim miktarı brüttür.
- Rapor miktar/tutar bağlantıları ilgili siparişlere; teslim miktarı bağlantısı ilgili cari/ürün ve sipariş tarih aralığındaki teslim edilmiş sevkiyatlara gider.
- Bölge/tür listeler arası bağlantılarda korunur. Tekil kayıt ve işlem formları mevcut yetki kontrolünü kullanır. Filtre değişiminde eski cari/ürün/kayıt seçimi ve sayfa sıfırlanır; tarihler korunur. Geciken isteklerin başka kapsam verisini göstermemesi için liste içerikleri kapsam değişiminde yeniden yüklenir.
- CSV çıktıları filtredeki veriyi içerir. Ürün raporunun CSV'si tüm filtreli satırları, ekrandaki tablo ve sayfa PDF çıktısı ise 50 satırlık sayfaları gösterir; özetler tüm filtreyi kapsar. Cari hareketlerde hem sayfa hem tam filtre çıktısı bulunur.
- Parça kataloğu bölgeden bağımsızdır; bölge filtresi katalogdaki parçaları değil yedek parça siparişlerini süzer. Kullanıcı, güvenlik ve denetim kayıtları bir satış bölgesi gibi sınıflandırılmaz.

`npm run verify` genel kontrolleri; `tests/business-filters.mjs` aynı caride iki sipariş türü, yurt içi/yurt dışı, gerçek/test, özel kg ürün, onay, sevkiyat, rapor/CSV, bağlanmamış avans ve sınıflandırma değişikliği senaryolarını doğrular.


## Teklif listesi ve ilk yurt dışı cari hazırlığı

`/teklifler` tarih türü (son sürüm belge tarihi / ilk oluşturulma / son işlem), tarih aralığı, cari, durum, model/metin, bağlı sipariş, dönüşüm ve döviz filtreleri içerir. CSV aynı filtrelerin tamamını, sayfalama dışında kullanır. Tutar sıralaması kayıtlı kurla TL karşılığıdır; miktarı belirtilmemiş teklifler sona gelir.

Paylaşılan 32 firmalık yurt dışı katalog, uygulamanın ilk normal açılışında bir kez hazırlanır. Kalıcı `foreign.catalog.initialized.v1` işareti sonraki açılışlarda yeniden aktarımı önler. Pasif kayıtlar açılmaz; ad/kod/bakiye/geçmiş üzerine yazılmaz. Çakışan eşleşmeler yönetici incelemesine bırakılır. Yurt içi kullanıcılar katalog yönetimi uç noktalarına erişemez.

Dağıtımda `.env` / servis içindeki DATA_DIR kalıcı mevcut veritabanını göstermelidir (örnek servis: `/var/lib/celmak/data`). Yeni sürümde veritabanı kopyalamayın; yerel deneme siparişlerini canlıya taşımayın. Katalog hazırlığı bir kayıp-veri geri yükleme mekanizması değildir; mevcut kalıcı disk ve yedek düzeni korunmalıdır.

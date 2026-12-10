# Teslim öncesi inceleme — 11 Aralık 2026

Bu not yerel kaynak kodu, mevcut otomatik testler ve izole geliştirme ortamındaki arayüz kontrollerini kapsar. Canlı veritabanına test işlemi yazılmadı. Testlerin geçmesi, her olası üretim senaryosunun hatasız olduğu anlamına gelmez.

## Bu incelemede düzeltilen bulgular

| Öncelik | Bulgu | Yapılan değişiklik |
|---|---|---|
| Yüksek | e-Belge sağlayıcısı seçildiğinde gerçek gönderim yapılmadan başarılı kuyruk mesajı gösteriliyordu. | Gerçek bağlantı olmadığı API ve arayüzde açıkça belirtiliyor. Yeni gönderim isteği 501 ile reddediliyor; sahte kuyruk kaydı oluşmuyor. Mevcut belge geçmişi korunuyor. |
| Orta | Sevkiyat planlama, yurt içi/yurt dışı ve ana mamul/yedek parça filtrelerini taşımıyordu. | Liste sorgusu ve yeni sevkiyata geçiş filtreleri koruyor. |
| Orta | Cari pasif yapıldığında mevcut onaylı siparişleri planlama listesinden kayboluyordu. | Bekleyen teslimatlar listelenmeye devam ediyor; pasif cari olduğu belirtiliyor. Yeni sipariş oluşturmadaki aktif cari kontrolü korunuyor. |
| Orta | Teslim edilmiş sevkiyata sonradan irsaliye numarası eklenemiyordu. | Yönetici ve sevkiyat kullanıcısı irsaliye, plaka, şoför ve teslim alan bilgisini düzenleyebiliyor. Durum, miktar ve finansal kayıtlar değişmiyor. İşlem denetim kaydına yazılıyor. |
| Orta | Aynı sevkiyatın eski ekran üzerinden güncellenmesi yeni belge bilgilerini ezebiliyordu. | Belge düzenlemesi ve güncel arayüzden durum değişikliğinde eski veri kontrolü var; çakışan istek 409 ile reddediliyor. |
| Orta | Sevkiyat sayaçlarından açılan liste seçili sipariş/cari bağlamını kaybedebiliyordu. | Sayaçlar arama ve tarih aralığıyla tutarlı hesaplanıyor; bağlantıları mevcut filtreleri koruyor. Yeni sevkiyatta seçili sipariş aktarılıyor. |
| Düşük | Yedek parça formundaki bazı açıklamalar onay bekleniyormuş gibi yazılmıştı. | Avans, peşinat, kart, açık hesap ve geçmiş tarih açıklamaları sipariş türüne göre değişiyor. |
| Düşük | e-Belgeler yükleme hataları yakalanmıyordu. | Ortak veri yükleme bileşeni, hata mesajı ve yeniden deneme kullanılıyor. |

## Doğrulama

`npm run verify`: TypeScript, ESLint, 27 test komutu ve üretim derlemesi.

Test kapsamı: sipariş/onay/revizyon, KDV dahil fiyat ve yuvarlama, avans ve fazla/eksik ödeme, tahsilat ve ters kayıt, çek/senet ve ciro geri alma, eski dönem kayıtları, cari-ekstre tutarlılığı, gerçek/test ayrımı, yurt dışı filtreleri, katalog ve siparişe özel ürünler, sevkiyat/iadeler, bildirim bağlantıları, yetkiler/oturumlar, kur, CSV, yedekleme, üretim başlangıcı ve tedarikçi eşleştirme.

Yeni regresyonlar: onaysız yedek parça, elden teslim, tekrar isteklerde mükerrer kayıt oluşmaması, teslim durumu hesapları, pasif cari teslimatı, planlama filtreleri, belge düzeltmelerinin yetkisi ve finansal değişmezliği, eşzamanlı güncelleme reddi, bağlantısız e-Belge isteğinin kayıt oluşturmaması.

Arayüz kontrolü: izole test hesabıyla giriş, yedek parça listesi, sipariş formu, onay yetkilisinin sorulmaması, elden teslim alanı ve buton değişimi, açıklamalar ve sevkiyat ekranı.

## Son site taramasında eklenen düzeltmeler

| Öncelik | Bulgu | Yapılan değişiklik |
|---|---|---|
| Yüksek | Tamamı nakit/kart ile ödenmiş siparişin PDF'inde toplam tutar hâlâ bakiye olarak görünüyordu. | Kayıtlı sipariş bakiyesi ilgili cari hareketlerinden hesaplanır. Kısmi tahsilat, ters kayıt, çek teslimi/karşılıksız çek, iade, revizyon ve kayıtlı kurdan avans mahsubu hesaba katılır. Genel cari ödemesi belirli bir siparişe kendiliğinden bağlanmaz. Henüz cari hareketi oluşmamış taslakta “Planlanan bakiye” yazılır. |
| Yüksek | Yerel üretim ortamı dosyası Docker derleme bağlamına girebiliyordu. | Ortam ve yerel veritabanı dosyaları derleme paketinden dışlandı; örnek ortam dosyası korunuyor. Docker imajı bu incelemede oluşturulmadı. |
| Orta | Ortak cari ekstresindeki bazı bağlantılar sorumluluk alanı dışındaki kayıtlara gidiyordu. | Hareket okunabilir kalır; açma yetkisi bulunmayan sipariş, sevkiyat ve evrak bağlantısı verilmez. Bildirim bağlantıları da aynı kurala uyar. |
| Orta | Sorumlu kullanıcıya izin verilmeyen cari sınıflandırma kontrolleri gösteriliyordu; çift rollü caride iletişim bilgisi düzenleme de reddedilebiliyordu. | İlgili kontroller salt okunur. Mevcut müşteri+tedarikçi türü korunarak iletişim bilgisi düzenlenebilir; sorumlu tedarikçi rolünü ekleyip kaldıramaz. |
| Orta | Cari düzenleme formu farklı kayıt kimliği ve geç gelen yanıtlar için yeterince ayrılmamıştı. | Form cari kimliğine bağlandı; eski veri isteği iptal edilir. |
| Orta | Mobil üst çubuk 390 piksel genişlikte yatay taşıyordu. | Alanlar esnek daralıyor. Tekrar kontrolde belge genişliği 375, ekran genişliği 390 pikseldi; yatay taşma yoktu. Menü ve arama düğmelerinin erişilebilir adları eklendi. |
| Düşük | Aynı şahıs alıcı tekrar girildiğinde mevcut kayda dönmek zahmetliydi. | Eşleşen alıcılar gösterilir; aktif kayıt doğrudan seçilebilir. Pasif kayıt açıkça belirtilir. Mükerrer cari oluşturulmaz. |
| Düşük | Onaysız siparişler yönetici onayı almış gibi etiketlenebiliyordu. | İlgili sipariş listesi ve detayında “Kesinleşti” etiketi kullanılır. Kayıtlı onay kuralı detayda gösterilmeye devam eder. |
| Düşük | Yalnızca onay ekranına yetkili okuyucu, siparişin sorumlu bilgisini göremiyordu. | Onay detayını okuyabilen kullanıcı sorumlu bilgisini de okuyabilir; değiştirme yetkisi verilmez. |

Tarayıcıda İş Merkezi, Cariler, Cari hesap/sevkiyat hareketleri, Siparişler, Yedek Parçalar, Raporlar, Evraksız Alacaklar, Şüpheli Alacaklar, Çek/Senetler, Tahsilatlar, Avanslar, Onaylar, Sevkiyatlar, e-Belgeler, İşlem Geçmişi, Güvenlik ve Kullanıcılar ekranları açıldı. Bu gezinmede ekran çökmesi veya konsol hatası gözlenmedi. Sipariş ve sevk formu önizlemeleri kontrol edildi. Tam ödenmiş test siparişinin PDF bakiyesi düzeltme sonrasında 0,00 TL olarak doğrulandı. Her olası kullanıcı adımı, cihaz ve üretim verisi kombinasyonu test edilmiş sayılmaz.

## Kararlaştırılan teslim kapsamı

Kullanıcı, sağlayıcı henüz belirlenmediği için bu teslimde PDF sipariş ve sevk formlarının kullanılmasını seçti. Gerçek e-Fatura/e-Arşiv/e-İrsaliye gönderimi kapsam dışıdır ve etkinmiş gibi sunulmaz. İleride entegrasyon için sağlayıcı, API sözleşmesi ve yetkili test erişimi gerekir. Gerçek üretim sunucusunda uçtan uca doğrulama bu incelemede yapılmadı. PDF sevk formu resmî e-İrsaliye değildir.

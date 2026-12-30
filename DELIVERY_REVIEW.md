# Yurt dışı siparişlerinde KDV — 27 Aralık 2026

- Yeni yurt dışı cari siparişlerinde ana mamul ve yedek parça satırları sunucuda %0 KDV ile hesaplanır. İstemci %10/%20 gönderse de satıra KDV eklenmez veya girilen fiyatın içinden ayrılmaz.
- Sipariş girişindeki KDV seçimi ve özeti; sıfır KDV'li yurt dışı sipariş detayındaki KDV sütunları ve PDF KDV satırı kaldırıldı. Revizyonda da aynı kural uygulanır.
- Girilen satış fiyatı/toplamı aynen korunur. Ortak katalog KDV oranları ve yurt içi siparişlerin hesabı değişmez.
- Eski finansal kayıtlar topluca güncellenmez. Daha önce KDV içeren tarihsel belgelerin kaydedilmiş KDV'si gizlenmez; açıkça revizyon yapıldığında yeni kural uygulanır.
- `tests/foreign-vat.mjs`: yabancı cari için ana mamul/parça, %20 gönderilen istek, revizyon, teslim sonrası kısmi iade, gerçek PDF bileşeninin çıktısı, katalog değişmezliği ve yurt içi KDV kontrolü.

---

# Teslim öncesi inceleme — 24 Aralık 2026

Bu tur kaynak kodu incelemesi, izole API testleri ve rapor bileşenlerinin HTML çıktılarıyla doğrulanmıştır. Canlı sunucuya değişiklik veya test kaydı gönderilmemiştir. Gerçek tarayıcıda tüm ekranların ve cihazların görsel kabul testi yapılmış sayılmaz.

## Düzeltilen bulgular

| Bulgu | Sonuç |
|---|---|
| Rapor geçişleri tarih ve cari bölgesini kaybedebiliyordu. | Tarih aralığı, onay bekleyenleri dahil etme ve bölge seçimi geçişlerde korunuyor. Bayi/model görünümü ve bayi filtresi de adres çubuğunda saklanıyor. |
| Bayi/model raporunda bölge değişikliği tarihleri sıfırlayabiliyordu. | Filtreler URL üzerinden yönetiliyor; yenileme ve geri dönüşte korunuyor. |
| Bayi dağılımında teslim bekleyen sütunu ve CSV çıktısı yoktu. | Bayi ve ürün satırlarında teslim bekleyen miktar; ayrıca görünen bayi filtresine uygun CSV eklendi. Brüt teslim ve iade ayrı gösteriliyor. |
| Makine raporuna tüm sipariş türleri parametresi verilince parça verileri de girebiliyordu. | Bayi/model raporu API ve arayüzde ana mamule sabitlendi. Ürün/sipariş raporu iki türü birlikte raporlamayı sürdürüyor. |
| Yedek parça sorumlusuna erişemediği makine ve şüpheli alacak raporlarının bağlantısı gösteriliyordu. | Rapor bağlantıları sorumluluk profiline göre sunuluyor. Yetkili hesaplar için mevcut raporlar korunuyor. |
| Çiğdem ortak onayları Onaylar ekranında görürken İş Merkezi'nde göremiyordu. | Ortak yetki kuralı tek yerde tanımlandı; İş Merkezi de aynı kuralı kullanıyor. |
| Yedek parça sorumlusunun tahsilat alarmında ana mamul vadeleri görünebiliyordu. | Alarm, sunucuda sipariş sorumluluk kapsamını da uyguluyor. |
| Ana sayfa bildirim bağlantıları, sorumluluk kapsamı uygulanmadan hazırlanıyordu. | Yetkisiz kayda giden bağlantılar bildirim ziliyle aynı şekilde engelleniyor. |
| Cari bölgesi filtreleri dağınıktı ve üst tahsilat alarmı bölge değişince yenilenmiyordu. | İlgili ekranlarda ortak Tüm cariler / Yurt içi carileri / Yurt dışı carileri seçimi; filtre değişiminde alarmın güncellenmesi ve önceki bölgenin verisinin temizlenmesi sağlandı. |

## Korunan işlevler

- `/raporlar`: Ürün ve sipariş raporu; ana mamul, yedek parça ve siparişe özel ürünler.
- `/raporlar/bayi-model`: Bayi/model raporu; model toplamı ve bayi dağılımı, sipariş/iade/net/teslim/bekleyen miktarları.
- Yedek parça, yurt dışı, evraksız ve şüpheli alacak raporları yetkileri kapsamında erişilebilir.
- `tests/report-preservation.mjs`: gerçek uygulamadaki iki ayrı rapor rotasını, oluşturulan rapor HTML'ini, miktarları, CSV düğmesini, tarih/bölge aktarımını ve sorumluluk profiline uygun bağlantıları doğrular. Bu test genel test paketine eklendi.

## Doğrulama

`npm run verify`: TypeScript, ESLint, 30 test komutu ve üretim derlemesi başarılı.

Testler sipariş, onay, revizyon, iade, sevkiyat, tahsilat/ters kayıt, avans, açılış bakiyesi, döviz, çek/senet/ciro, raporlar/CSV, geçmiş veri geçişleri, test verisi izolasyonu, bildirimler, kullanıcı yetkileri ve üretim başlangıç senaryolarını kapsıyor.

Yerel veritabanında salt okunur kontrol: SQLite bütünlük sonucu `ok`; yabancı anahtar hatası 0; cari bakiye/hareket farkı 0; aynı süreçte mükerrer bekleyen onay 0; sipariş miktarını aşan aktif sevk kalemi 0. Bu sonuçlar canlı veritabanı için verilmiş bir doğrulama değildir.

Bu turdaki değişiklikler henüz commit/push veya canlı dağıtım yapılmadan çalışma alanında hazırdır. Resmî e-Belge entegrasyonu ve e-posta gönderimi daha önce kararlaştırıldığı gibi bu teslim kapsamına eklenmemiştir.

---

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


## Yurt dışı ödeme koşulları — 27 Aralık 2026

Yeni yurt dışı ana mamul ve yedek parça siparişlerinde ayrı koşul/plan kullanılır: tamamı peşin, %50/%50, %30/%70, vadeli, D/P at sight, D/A ve özel plan. Vade önerileri 15/30/45/60/75/90 gün; başlangıç esası açıkça seçilir. Belirsiz CAD/B/L 30–60 ifadeleri hazır seçenek yapılmadı. Teslimat öncesi bölümün tarihi elle belirlenir; sevk/teslim olayından otomatik tarih veya engel üretilmez.

Koşul seçimi tahsilat oluşturmaz. Başlangıç tarihi bilinmeyen satırda `due_date` boş metindir (mevcut NOT NULL tabloyla uyumlu); alarm, iş merkezi ve cari ekranında gecikmiş sayılmaz. Başlangıç tarihi girilince gün eklenerek vade hesaplanır. Erken kısmi tahsilat varsa eksik başlangıç tarihi yine tamamlanabilir; daha önce kaydedilmiş tarih değiştirilmez. Gerçekleşmiş B/L/ibraz/kabul tarihleri geleceğe girilemez. Tarih değişikliği bakiye veya tahsilat tutarını değiştirmez; eski değer denetimi ve işlem geçmişi vardır.

Gerçek para girişi mevcut, vadeye bağlı tahsilat ve iptal mekanizmasıyla izlenir. Mevcut avans önce ilk ödeme bölümlerinden düşülür; yeniden tahsilat yaratılmaz. Revizyonda tahsil edilmiş/kısmen tahsil edilmiş bölümler sabit tutulur; yeni koşul yalnızca değiştirilebilir kalan tutara uygulanır. Geçmiş bölümlerin ödeme koşulu korunur. Eski siparişler otomatik dönüştürülmez; yurt içi seçenekler korunur.

Raporlar > Yurt dışı ödeme takibi: koşul, tarih bekleyen, vadesi gelen/gelecek, geciken, kısmi ve tam tahsilat filtreleri; sipariş/cari bağlantıları, CSV ve yazdır/PDF. Plan bakiyesi ile genel cari bakiyesi ayrıdır; genel ödemeler ve iadeler otomatik olarak belirli bir vadeyi kapatmaz. Farklı para birimleri toplanmaz. Sipariş PDF'sinde İngilizce koşul ve kesinleşmiş/bekleyen tarihler gösterilir.

Doğrulama: `tests/foreign-payments.mjs` izole veritabanında koşullar, gün seçenekleri, bilinmeyen tarihler, tahsilatsız kayıt, kısmi tahsilat, revizyon, avans, kapsam/yetki, PDF ve yurt içi uyumluluğunu kontrol eder.


## ÇELMAK / ÇELPA şirket hesapları ve teklifler — 27 Aralık 2026

Cari ve ürün kartları ortaktır. Finansal şirket kapsamı tek seçimlidir; ÇELMAK ile ÇELPA tutarları birleştirilmez. Eski kayıtların şirketi ÇELMAK olarak korunur. Şirket bilgisi sipariş, tahsilat, hesap hareketi, sevkiyat, çek/senet, açılış/avans düzeltmeleri ve mutabakatlarda tutulur. ÇELPA finansal işlemleri yurt dışı carilere açıktır. Bağlı kayıttan şirket belirlenir; farklı şirket kaynaklarıyla işlem reddedilir. Açılış bakiyesi anahtarı şirkete göre ayrılır. SQLite göçü kayıt kimliklerini, bağlantıları ve mevcut tutarları korur; tekrar çalıştırılabilir. Geçmiş ÇELMAK bakiye önbelleği korunur; ÇELPA bakiyesi kendi hesap hareketlerinden hesaplanır.

Teklifler yeni bir satış ekranıdır. Şirket, yurt dışı alıcı, ürünler, manuel döviz fiyatı, miktar (isteğe bağlı), geçerlilik, ödeme koşulu ve teslimat notları kaydedilir. Her revizyon değiştirilemez bir anlık görüntüdür: alıcı/firma bilgileri, ürün adı/modeli, fiyat ve koşullar eski PDF'de korunur. Gönderildi/dönüş bekleniyor/kabul/ret durumları kullanıcı tarafından işaretlenir; e-posta gönderilmez. Teklif herhangi bir muhasebe veya sevkiyat hareketi üretmez.

Gönderilmiş ve geçerli bir sürümden sipariş hazırlanabilir. Kabul edilen ürün/miktarlar kullanıcı tarafından seçilir; fiyat veya ödeme koşulu siparişte değiştirilebilir. Şirket ve alıcı korunur. Kaynak teklif/revizyon siparişe kaydedilir. Sipariş kaydı ve teklifin dönüştü işareti aynı işlem içinde tamamlanır; hata olursa ikisi de geri alınır. İkinci dönüşüm reddedilir. Yurt dışı siparişlerinin mevcut doğrudan kesinleşme kuralı korunur.

İlk teklif çıktısı yazdır/PDF olarak hazırdır. ÇELPA çıktısında ÇELMAK logosu veya vergi kimliği kullanılmaz; yüklenmemiş şirket logosu/banka/proforma tasarımları uydurulmaz. Nihai şirket şablonları ayrıca eşleştirilecektir. Para birimleri arasında otomatik fiyat dönüştürülmez; kur açıkça girilir. Miktarsız fiyat teklifinde toplam/ödeme tutarı yerine birim fiyat ve yüzdeler gösterilir.

Yeni doğrulamalar: `tests/company-accounts.mjs` ve `tests/quotes.mjs`; ortak cari ve şirket hesap ayrımı, kaynak/şirket uyuşmazlığı, açılış/avans, filtreli ekstre/rapor, sürüm korunumu, sıfır finansal etki, atomik dönüşüm, mükerrerlik ve ÇELPA sipariş PDF kimliği.

## İhracat belgeleri ve ürün teknik kartları — 27 Aralık 2026

- Yurt dışı belge değişiklikleri dosya/sipariş sorumlusuna veya yöneticiye açıktır. Yedek parça sorumlusu yalnızca tamamen parça içeren dosyaları okuyabilir; yurt dışı belge düzenleme yetkisi verilmez.
- ÇELMAK/ÇELPA için ayrı firma, para birimine bağlı banka hesabı ve belge şablonu ayarları eklendi. Firma/adres ve banka verileri teyitsiz örneklerden doldurulmaz; şirket ve banka teyidi kullanıcı tarafından girilir.
- `/ihracat-dosyalari` altında aynı alıcı/şirket/para birimindeki ana mamul ve parça siparişleri bir dosyada toplanabilir. Tekliften siparişsiz proforma dosyası açılabilir; sonradan uygun siparişler bağlanabilir. Mevcut ayrı sipariş akışları korunur.
- Düzenlenebilir proforma, commercial invoice ve packing list; alıcı/consignee, teslim şekli ve yeri, yükleme/varış bilgileri, banka, ödeme koşulları, fiyat/indirim/navlun/sigorta, HS, ağırlık ve seri alanları eklendi. Belgeye özel değişiklik ürün veya siparişi değiştirmez; kaynak fiyat/teknik bilgi değişikliği gerekçelendirilir.
- Her kayıt yeni, değiştirilemez payload + HTML sürümü yaratır. Kesinleştiren/iptal eden kişi ve not geçmişte tutulur. Yeni taslak eski kesinleşmiş sürümü kaldırmaz. Yazdır/PDF çıktısı kayıtlı sürümü kullanır; taslak ve iptal durumu ayrıca işaretlenir.
- Invoice ve packing miktarları, başka kesinleşmiş belgelerde ayrılan miktarlarla birlikte denetlenir. İptal rezervasyonu serbest bırakır. Belge işlemleri cari hesap, tahsilat, sipariş veya sevkiyatı yeniden işlemez.
- Kesinleşmiş belgeye bağlı ürün kalemlerinin anlamlı değişiklik/silinmesi, iadesi ve ilgili iptaller önce belgenin iptalini gerektirir. Aynı değeri koruyan güncellemeler (ödeme revizyonu gibi) engellenmez.
- Kap adedi elle girilir; ürün adedinden türetilmez. Birden çok ürünün aynı paket grubunda olması desteklenir. Paket grubunun toplam net/brüt kg değeri kap sayısıyla tekrar çarpılmaz ve birim referans brüt kg tekrar eklenmez. İçerik miktarları ve net kg toplamları kontrol edilir. Firma kap tanımını teyit edene kadar kesinleştirme yapılmamalıdır.
- Ürün kartına İngilizce ad, birim net/brüt kg, ürün/paket referans ölçüleri, HS/GTİP, not ve gerçek görsel yükleme eklendi. Bilinmeyen alanlar boş kalır. Siparişte kullanılmış ürünün birimi değiştirilerek geçmiş miktarların anlamı bozulamaz. Görseller kaldırıldığında eski belge görüntüleri korunur.
- `/katalog-gorselleri`: yerel XLSX/DOCX içindeki raster görseller önizlenip elle doğru ürün koduna bağlanır; model varyantı tahmin edilmez. Arşiv/görsel boyutu, dosya yolu ve açılma sınırları uygulanır; SVG/çalıştırılabilir içerik alınmaz.

İlk Library aktarımındaki erişim sorunu, kullanıcının özgün XLSX ve DOCX dosyalarını 27 Aralık 2026'da yerel proje üst klasörüne kopyalamasıyla aşıldı. Dosyalar açılıp gerçek resimler çıkarıldı. 110 ürün için 116 fotoğraf bağlantısı (62 ayrı raster dosyası) eklendi. DOCX'teki altı diskli biçme satırı, sıkmalı/sıkmasız ayrımıyla birincil görsel olarak eşleştirildi. XLSX'teki EMF görüntüler PNG'ye çevrildi; kaynakta tanımlı kırpma korundu. Katalogda aynı fotoğrafın birden fazla modelde kullanıldığı satırlar olduğu gibi izlendi; model resimleri üretilmedi. 15 varyantın özgül resmi net olmadığı için boş bırakıldı. Fiyatlar ve teknik veriler aktarılmadı. Gelecekte gelecek kg/birim/HS listesi henüz yüklenmedi. Yeni şablonlar düzenlenebilir ortak belge düzenidir; örnek PDF'lerin birebir grafik kopyası veya resmî elektronik belge entegrasyonu değildir.

Doğrulama: tüm mevcut test paketi, lint, TypeScript kontrolü ve üretim derlemesi başarılı; ayrıca `tests/export-documents.mjs`, `tests/archive-images.mjs` ve `tests/export-ui.mjs` şirket/yetki sınırları, kayıt korunumu, gerçek byte görseli, kaynak miktarları, ortak paket hesabı ve düzenleme ekranlarını kontrol eder. Canlıya dağıtım ve Git push bu adımda yapılmadı.

Gerçek görsel aktarımı doğrulaması: `tests/catalog-photos.mjs`; kaynak SHA-256, dosya bütünlüğü, tam model/ad/kategori eşleşmesi, tekrar çalıştırmada mükerrer görsel oluşmaması, kullanıcı tarafından kaldırılan görselin geri gelmemesi, fiyat/teknik/finans verilerinin korunması ve Docker derlemesine görsel dosyalarının kopyalanması. Yerel veritabanı yedeği alındı; aktarım öncesi/sonrası bakiye, sipariş kalemleri, hareketler, tahsilatlar, sevkiyatlar ve ürün fiyat/stok alanları birebir aynı doğrulandı.

## Esnek yurt dışı ödeme planları ve tahsilat beklentileri — 27 Aralık 2026

Tüm yurt dışı ödeme şablonlarında yüzdeler, bölüm sayısı, İngilizce açıklamalar, vade başlangıcı ve gün sayısı düzenlenebilir. Şablon kimliği başlangıç önerisi ve filtre olarak kalır; belge açıklaması gerçek kaydedilen satırlardan üretilir. %50/%50 şablonuyla %20/%80 veya üç bölüm %20/%30/%50 oluşturmak mümkündür. İki bölümlü planda bir yüzde değişince diğer yüzde %100'e tamamlanır. Her pay pozitif ve toplam %100 olmalıdır; 24 bölüm sınırı vardır. Kuruşlar birikimli pay üzerinden dağıtılır; çok küçük tutarlarda negatif son ödeme oluşmaz.

Yeni peşin/kalan şablonları müşteriyle sipariş teyidi ve yükleme öncesi ödeme aşamalarını önerir. Teyit tarihi sistemdeki yönetici onayı veya sipariş oluşturma tarihinden türetilmez. B/L üzerindeki tarih, bankaya ibraz/görülme tarihi ve kabul tarihi birbirinden ayrı seçilir. Yeni bir olay tarihi bilinmiyorsa boş kalır; gerçekleşen tarihler geleceğe girilemez. Doğrudan/yükleme öncesi ödeme tarihi ise elle belirlenir. D/A için vade başlangıcı ve evrakta kullanılacak tam İngilizce ifade firma teyidi beklemeye devam eder; sistem bunları tek bir zorunlu başlangıca çevirmiyor. Önceden kaydedilen teslimat öncesi açıklamalar ve tarihler yeni yükleme öncesi varsayımına dönüştürülmez.

Her ödeme bölümünün oluşturulduğu plandaki yüzdesi ayrıca saklanır. Revizyonda tahsil edilmiş/kısmen tahsil edilmiş yükümlülükler kendi plan payı, vade ve tahsilat beklentisiyle korunur; yalnızca değiştirilebilir açık bölümler yeniden planlanır. Yüzdesi bilinmeyen eski revizyon satırlarına tutardan oran uydurulmaz. Beklenen tahsilat tarihi ve açıklaması ayrı takip alanlarıdır; kararlaştırılan vade, borç, tahsilat veya ödeme planı metnini değiştirmez. Tarih/not değişikliği gerekçe, kullanıcı ve önceki değerle denetlenir. Kapanmış veya iptal edilmiş ödeme bölümü değiştirilemez; şirket/sorumlu sınırları ve eşzamanlı eski-değer kontrolü uygulanır. Rapor ve CSV'de kararlaştırılan vade ile beklenen tahsilat ayrı gösterilir; gecikme her zaman kararlaştırılan vadeye göre hesaplanır. Ödeme koşulu veya gecikme otomatik sevkiyat engeli yaratmaz.

Kap açıklaması da firmadan gelen tanıma göre açıklaştırıldı: 10 parça tek sandıktaysa 1 kap, tek makine 3 sandıktaysa 3 kap. Ürün adedi, kap adedi ve paket ağırlıkları ayrı kalır.

Doğrulama: `tests/flexible-foreign-payments.mjs` bütün şablonlarda %20/%30/%50 düzenlemeyi, %20/%80 tamamlamasını, küçük tutar yuvarlamasını, ayrı tarih esaslarını, asıl vade/finans korunmasını, tahsilat beklentisi, rapor, eski-değer, kullanıcı/şirket sınırlarını, tahsil edilmiş revizyon satırlarının korunmasını ve kilitsiz düzenleme ekranını kontrol eder. Önceki `tests/foreign-payments.mjs` yeni esnek şartlara göre güncellendi; yurt içi akış ve eski sözleşme metinleri korunur.

## Firma teyidiyle evraklı ödeme ayrımı — 27 Aralık 2026

Yeni açıklamalar doğrultusunda yüzdelerin esnekliği korunurken ödeme yönteminin anlamını belirleyen kurallar ayrıldı. Her ödeme satırının gerçek yöntemi ayrıca saklanır; başlangıç şablonu farklı olabilir. Böylece %20 ön ödeme + %80 D/P at sight gibi karma planlar kurulabilir. Yeni B/L vadeli ve evrak mukabili şablonları eklendi; raporda gerçek yönteme göre filtre bulunur ve CSV'ye de aktarılır.

- B/L vadeli bölüm: başlangıç B/L üzerinde yazan evrak tarihidir. Fiilî yükleme, tahminî gemi kalkışı veya bankaya ulaşma tarihi buraya otomatik kopyalanmaz.
- Evrak mukabili bölüm: firma açıklamasına göre evrakın alıcının bankasına ulaştığı tarih (`BANK_RECEIPT`) + seçilen gün. Bu tarih evrakın görülme/ibraz tarihinden ayrı bir seçenek olarak tutulur.
- D/P at sight bölümü: görülme/ibraz tarihi, 0 ek gün. Yüzde ve açıklama düzenlenebilir; tarih esası/gün sayısı yöntem kuralına bağlıdır. 30/60/90 gün eklemek için uygun vadeli yöntem seçilmelidir. Bu kural hem arayüzde hem sunucu doğrulamasında uygulanır. Sadece şablon adını değiştirip gerçekte D/P at sight yazan bir açıklamaya vade eklemek de engellenir.
- D/A için firma teyidi bekleyen başlangıç varsayımla değiştirilmez. Sözleşmeye göre ayrıca seçilebilir.

Eksik olay tarihi bekleniyor olarak kalır; gerçek olay tarihi geleceğe girilemez. Görülme/bankaya ulaşma tarihi girmek tahsilat oluşturmaz ve borcu kapatmaz. Gecikme veya belge yöntemi sevkiyatı otomatik engellemez. Eski sözleşme metinleri, vadeler, tahsilatlar ve kayıtlı belge sürümleri yeniden yazılmaz. Önceden kaydedilmiş yöntem/vade çelişkisi varsa detay ve rapor uyarır; kullanıcı revizyonla kontrol eder. Böyle bir kaydı güncellemek üzere tarihi sıfırlamak veya geçmiş borcu kaydırmak otomatik yapılmaz. Önceki bölümdeki sınırsız şablon gün/esas esnekliği, bu teyit edilmiş yöntem kuralları için sınırlandırılmıştır.

Doğrulama: `tests/documentary-payments.mjs` B/L evrak tarihi ve bankaya ulaşma tarihinin farklı vadelerini, vadesiz D/P kontrolünü (özel planda da), karma %20/%80 planını ve gerçek yöntem filtresini, API kurallarını, olay tarihi tamamlama, tahsilat oluşmaması, geçmiş kayıtların korunması ve çelişki uyarılarını test eder. Esneklik testleri, yüzdelerin açık kalmasını ve yöntem kurallarının korunmasını birlikte kontrol eder.


## 27 Aralık 2026 — Yurt dışı opsiyonlu römork pilotu

- Kaynaklar: SINGLE AXLE ve POOL TYPE TRAILER fiyat listeleri, REV1 / 25.12.2026. PDF tablolarındaki 4 tek dingil ve 7 havuz kasa tandem model işlendi.
- Yalnızca yurt dışı ana mamul siparişlerinde “Opsiyonlu Römorklar” seçimi. Fiyatlar elle girilir; EUR katalog bedelleri yalnızca örnek olarak görünür. Opsiyon fiyatı uydurulmaz.
- Ana ürün kimliği ve Römorklar kategorisi korunur; donanımlar sipariş kaleminde doğrulanmış sürümlü anlık kopya olarak saklanır. Aynı model farklı donanımlarla ayrı satırlara eklenebilir; aynı donanım tekrarında miktar artırılır.
- Katalogda bulunmayan 20 ton havuz kasa modelinin yalnızca yurt dışı konfigürasyonunda seçilebilen kaydı eklendi. Üretici model kodu verilmediğinden ÇE kodu uydurulmadı.
- Yurt dışı referans ölçüleri ortak ürün teknik kartına veya yurt içi ölçülere yazılmaz. Ton kapasitesi makinenin ağırlığı değildir. Üç yöne damper yalnızca tek dingilli listededir; havuz kasada merdiven/su deposu standarttır.
- Donanım bilgisi sipariş detayı, kopya, revizyon, sevkiyat seçimi ve sevk formu, sipariş PDF’si ve ihracat belge kaynaklarına taşınır. Model raporundaki toplulaştırma korunur; ürün raporuna kalem bazlı donanım/teslim/kalan sevk detayı ve CSV eklenir.
- Sevkiyat/iade geçmişi veya kesinleşmiş ihracat belgesi olan kalemin donanımı değiştirilemez. Fiyat revizyonunda alanı göndermeyen istemcilerde kayıtlı donanım korunur; taslakta belirsiz silmeye izin verilmez. Donanım değişikliği revizyon geçmişinde tutulur.
- Geçmiş serbest metin römork siparişleri dönüştürülmez. Fiziksel uyumluluğu belgede belirtilmeyen ek donanımların üretim teyidi gerekir; ek ilaveler için hacim/ölçü tahmini yapılmaz.
- Otomatik testler geçici veritabanında çalışır. Yerel ekran denemesinde sipariş/tahsilat kaydı oluşturulmaz.

- Doğrulama sonucu: `npm run verify` başarılı (tip denetimi, ESLint, tüm API/UI yardımcı testleri, üretim derlemesi ve katalog varlıkları çalışma testi). Son revizyon geçmişi UI değişiklikleri ayrıca ESLint ile kontrol edildi; `git diff --check` temiz.
- Yerel SQLite yedeği alınıp bütünlüğü doğrulandı. Uygulama başlangıcı ve kayıtsız tarayıcı denemesi sonrasında satışlar, kalemler, cariler, hesap hareketleri, ödeme vadeleri, sevkiyatlar, sevkiyat kalemleri ve tahsilatların önceki verileri değişmedi.
- Tarayıcıda yurt dışı alıcı seçildiğinde pilot alanının açılması, farklı donanımlı iki aynı model satırı, sıfır başlangıç satış fiyatı, 20 ton havuz kasa modeli ve konsolda hata bulunmaması doğrulandı. Geçici sepet kalemleri kaldırıldı; sipariş kaydedilmedi. Canlıya gönderim yapılmadı.


## 27 Aralık 2026 — Sipariş bölgesi ve özet okunurluğu

- Selin (ALL sorumluluk alanı) için gizli bir yurt dışı yetki kısıtlaması bulunmadı. İncelenen yerel veritabanında 3 yurt içi ve 32 yurt dışı aktif cari vardı; alfabetik sıralama yurt dışı firmaları başta gösteriyordu. Canlı cari sayılarıyla yerel veriler aynı varsayılmaz.
- Sipariş oluşturma ekranına Tüm cariler / Yurt içi sipariş / Yurt dışı sipariş seçimleri ve gerçek erişilebilir cari sayıları eklendi. Ayrı veri modeli oluşturulmadı; mevcut sipariş/rapor/şirket ayrımı korundu. Siparişler listesinde de bölge seçimi ve yeni siparişe açık bölge aktarımı eklendi.
- Yeni siparişin cari listesi, önceki raporun market/Agro filtresini sessizce devralmaz. Sunucudaki sorumluluk kısıtlamaları korunur. Cari seçeneklerinde yurt içi/yurt dışı ve ülke yazılır. Bölge değişiminde kapsam dışı seçili cari ve avans temizlenir; ÇELPA'dan yurt içine geçişte ÇELMAK cari hesapları yeniden okunur.
- Beyaz kurumsal özet zemini ile eski koyu tema beyaz yazı renginin çakışması düzeltildi. Tutarlar koyu, genel toplam kırmızı ve düğme kurumsal renkte. Dar form alanları için tek kolon ve ürün kalemi yerleşimi eklendi.
- Selin oturumuyla yurt içi üç cari ve yurt dışı 32 cari tarayıcıda doğrulandı. Kaydedilmemiş 2.000 TL'lik kalemde özet tutarlarının renkleri ve toplamları kontrol edildi; 1366 ve 1920 piksel genişlikte yatay taşma görülmedi. Deneme sekmesi kaydetmeden kapatıldı.
- Kullanıcının yerelde oluşturduğu sipariş silinmez veya canlıya taşınmaz. `data/` Git dışında; `git ls-files data` boş. Veritabanı/yedekler kod paketine eklenmez.

- Son kontrol: `npm run verify` başarılı. Eski `bolge` bağlantıları ve ÇELPA liste sekmesi ayrımı sonrası hedefli test/ESLint ve üretim derlemesi tekrar başarılı; `git diff --check` temiz. Canlıya gönderim yapılmadı.


## 27 Aralık 2026 — Bölge yetkileri ve teslim akışı

- Yeni `users.market_access` alanı mevcut rollere ek bir sınırdır. Bülent e-posta hesabı FOREIGN; Serkan ve Zafer'in belirtilen hesapları DOMESTIC kapsamındadır. Var olan unvan, parola ve geçmiş kayıtlar değiştirilmez. Zafer yurt içi onay yetkisini korur; Çiğdem gibi tam kapsamlı yöneticiler iki tarafı görür.
- Kapsam sınırı ADMIN rolü için de geçerlidir. Koleksiyonlar, rapor/CSV, doğrudan cari/sipariş/sevkiyat/evrak kimlikleri, iç içe mutasyon referansları, onaylar, bildirim metni/sayısı, genel arama ve sorumluluk devri sunucuda kontrol edilir. Dar kapsamlı hesaplar genel kullanıcı yönetimi ve tüm işletmeyi içeren audit/purchasing-sync ekranlarına erişmez.
- Sorumluluk profili ile cari bölgesi ayrı tutuldu. Yurt dışı profili kendi sorumlu olduğu siparişlerde revizyon, ödeme ve sevkiyat yapar. Ortak kayıtlarda önceki tek işlem sorumlusu kuralı korunur. Yurt içi kullanıcılar ihracat dosyası, teklif, dış ödeme raporu ve ihracata özel model ekranlarını görmez.
- Römork seçicisinde Türkçe donanım grupları, arama, seçilen opsiyonlar, temizleme ve dört temel teknik bilgi kartı eklendi. Teknik ayrıntı ve standartlar açılır alanda. Saklanan donanım ve İngilizce belge açıklamaları korunur; örnek fiyat yine satış fiyatına aktarılmaz.
- Sipariş detayında kesinleşme, sevkiyat, ihracat belgeleri ve ödeme takibi ayrı adımlar olarak gösterilir. Sevkiyat ve dosya/belge bağlantıları yetkiye ve sahipliğe göre çıkar. Dosya varsa mevcut dosya açılır; proforma, ticari fatura, paketleme listesi ve sevk formu ilgili kayda götürür. Kesinleşmenin tahsilat veya sevk anlamına gelmediği açıkça yazılır.
- Ürün ve sipariş raporunda sipariş metriği siparişlere; cari metriği rapordaki carilere (pasifler dahil); ürün metriği filtrelenmiş ürün tablosuna gider. Bayi/model raporu ve ürün/sipariş raporu birlikte korunur.
- Eksik firma/ürün/teslim bilgileri ve örnekler 3 sayfalık PDF olarak hazırlandı, görsel kontrolden geçirildi ve kaydedildi. Firma teyidi beklenen adres/banka/teknik bilgiler uydurulmaz. PDF formları resmi e-Fatura veya e-İrsaliye gönderimi yerine sunulmaz; sağlayıcı henüz belirlenmemiştir.
- Kapsam testleri ve tüm mevcut `npm run verify` kontrolleri geçti. Eklenen yurt dışı sevkiyat/dosya ve adım ekranı render testi ayrıca geçti. 8 yerel cari/finans/sipariş/sevkiyat tablosu değişiklik öncesi SHA-256 ve satır sayılarıyla aynı. Kullanıcının yerel deneme siparişi korunur; veri klasörü Git dışında. Canlıya gönderim yapılmadı.


### 27 Aralık — düzenleme onayı ve görünür değişiklik geçmişi

- Mevcut iş kaydı PUT/PATCH/DELETE işlemleri ve revizyon, iade, ters kayıt, onay kararı, belge kesinleştirme gibi durum değişikliklerine ortak onay/gerekçe penceresi eklendi. Okuma, bildirim okundu işareti, oturum açma ve yeni sipariş kaydı bu pencereye dahil değildir.
- Mevcut ayrıntılı finansal onayını alan avans/tahsilat düzeltmeleri ikinci kez aynı onayı istemeden gerekçeyi kayda aktarır.
- Eski/yeni değerler formda mevcutsa gösterilir; parola ve gizli alanlar önizlemeye veya genel kayıt geçmişine alınmaz. Tüm kalem/ödeme planı kontrolünün formdan yapılması gerektiği açıkça belirtilir.
- Audit kayıtlarına gerekçe, istemci onayı ve şirket kapsamı eklendi. İşlem Geçmişi ve CSV gerekçeyi gösterir. Cari ve sipariş detaylarında son 100 işlemlik değişiklik geçmişi bulunur; eski kayıtların mevcut reason alanı da okunur.
- Sipariş formundaki isim ayrı bir işlemle düzenlenebilir. Giriş yapan kullanıcı değiştirilmez; eski değer kontrolü eşzamanlı değişikliği engeller. Kesinleşmiş ihracat belge sürümleri korunur.
- Muhasebe tutarları doğrudan geçmişten silinmez; mevcut revizyon/ters kayıt akışları ve rol, bölge, sorumluluk sınırları korunur.
- Yeni test: tests/change-confirmation.mjs — vazgeçmede sıfır istek, gerekçe/kimlik kaydı, gizli alanların dışlanması, şirket/bölge izolasyonu ve eski değer çakışması.
- Yerel sekiz iş tablosu yedekle satır bazında karşılaştırıldı: cari, sipariş, kalem, muhasebe hareketi, vade, sevkiyat, sevkiyat kalemi ve tahsilat verileri değişmedi. Canlıya veri aktarımı yapılmadı.
- Eksik bilgiler PDF'inin D/A vade başlangıcı ve tam İngilizce ödeme cümlesi soruları güncellendi. Yanıt gelmeden yeni D/A başlangıç varsayımı uygulanmadı.


### 27 Aralık — tekliften siparişe aktarım, liste filtreleri ve cari hazırlığı

- Seçilen teklif sürümündeki ürünler, fiyatlar, bilinen miktarlar, döviz, referans kur, ödeme ve teslimat koşulları sipariş formuna otomatik aktarılır. Miktarı boş birim fiyat tekliflerinde otomatik 1 adet varsayılmaz; miktar açıkça tamamlanır. Ürün listesi yüklenemediğinde boş siparişe devam edilmez.
- Sipariş hazırlığında ürün ekleme/çıkarma, bilinen miktar/fiyat ve ticari koşul değişiklikleri karşılaştırılır. Değişiklik gerekçesi sunucuda da doğrulanır; kaynak teklif sürümü ve dönüşüm anındaki farklar değişmez kayıtta saklanır. Kaydedilmeden teklif siparişe dönüşmez. Teklifteki B/L/banka/teyit olay tarihleri yeni siparişin gerçekleşmiş olayı gibi taşınmaz.
- Taslak durumdaki geçersiz müşteri dönüşü düğmeleri pasiftir; adımlar açıklanır. Önceki sürüm bağlantısı ve sipariş bağlantısı korunur. Aynı teklif ikinci kez siparişe dönüşmez.
- Teklif listesinde tarih türü/aralık, cari, model/metin, durum, sipariş numarası/dönüşüm ve para birimi filtreleri; tarih/cari/TL karşılığı tutar sıralaması; durum kartları, sayfalama ve filtreyle aynı CSV çıktısı bulunur. Bilinmeyen miktar toplam 0 olarak gösterilmez.
- Teklif, cari, ürün, sürüm, durum ve bağlı sipariş bağlantıları ilgili kaydı açar. Responsive yerleşimde sayfa sağa taşmaz; geniş tablo kendi alanında kaydırılır.
- Yurt dışı firma kataloğu ilk normal uygulama açılışında bir kez hazırlanır; işaret system_settings içinde kalıcıdır. Tekrarlanan açılış arşivlenmiş/yeniden adlandırılmış kayıtları geri açmaz veya geçmişi değiştirmez. Çakışan ülke/test/çoklu isimler otomatik birleştirilmez. Kodlar mevcut yerli cariler yeniden numaralandırılmadan tahsis edilir. Otomatik işlem sistem aktörüyle audit kaydı bırakır.
- Canlı kalıcı veri için DATA_DIR aynı dizini göstermeli; bu çalışma canlı sunucunun disk/servis ayarını doğrulamamıştır. Yerel veritabanı dağıtıma alınmaz.
- Üretim koşulunda gerçek yeniden başlatma testi: 32 kayıt otomatik hazır, mükerrer kayıt yok, pasif/yeniden adlandırılmış kayıtlar korunmuş, yurt içi bakiyeler ve muhasebe geçmişi aynı. Yerel 11 iş tablosu işlem öncesi hash ile karşılaştırıldı; değişmedi.


### 27 Aralık — anlaşılır ihracat dosyası çalışma alanı

- Dosya listesi kartlara dönüştürüldü: sipariş/belge/taslak sayıları, önerilen sonraki iş ve doğrudan ilgili kayda bağlantılar var. Cari, tarih, aşama, metin/sipariş/teklif araması ve sıralama URL'de korunur. Tarihler Türkiye saatine göre süzülür.
- “Burada ne yapacağım?” başlangıcı ile proforma, ticari fatura ve paketleme listesinin amacı kısa açıklanır. İş akışı zorunlu doğrusal bir sıra veya gümrük işleminin tamamlandığı iddiası değildir. Resmî e-Fatura/e-İrsaliye gönderimi eklenmemiştir.
- Dosya içinde kaynak sipariş / sevkiyat / belge kartları, mevcut taslağa devam etme, ek belge hazırlama ve firma/alıcı/ürün eksiklerine bağlantılar bulunur. Salt okunur kullanıcıya çalışmayan sipariş bağlama bağlantısı gösterilmez.
- Belge ön kontrol listesi eksik bilgiden ilgili düzenleme alanına yönlendirir. Sunucudaki kesinleştirme ve fiziksel/finansal tutarlılık kontrolleri korunur; ön kontrol tüm doğrulamaların yerine geçmez. Kap adedi, gerçek paket grubu ve net/brüt kg açıklamaları sadeleştirildi.
- Yeni dosyada kaynak seçimi açıklanır, geçersizleşen siparişler sessizce çıkarılmaz; yeniden kontrol istenir. Kaydedilmemiş dosya formundan ayrılma korunur.
- Dosya adı eski değer kontrolü ve denetim kaydıyla değiştirilebilir; şirket, müşteri, belge numarası, belge içerikleri ve finansal kayıtlar bu işlemle değişmez. Sipariş bağlamada da ortak gerekçe/onay penceresi çalışır.
- Yeni UI testleri: mevcut proforma taslağını yeniden oluşturmadan açma, siparişsiz dosyada ticari fatura engeli, sevkiyatsız paketleme yönlendirmesi, ön kontrol alan bağlantıları ve şirket koruması. API testi: dosya adı yetkisi, eski değer çakışması, finansal değişmezlik ve liste özet sayıları.


### Teklif ve ihracat belgeleri — adımlı hazırlama ekranları

- Teklif hazırlama dört anlaşılır aşamaya ayrıldı: şirket/alıcı, ürün/fiyat, ödeme/teslim, son kontrol. Aranabilir ürün kartları, elle fiyat girişi, canlı özet ve doğrudan ilgili bölüme giden eksik bilgi bağlantıları eklendi. Bilinmeyen miktar boş kalır; önceki teklif sürümü ve kaynaktaki fiyatlar korunur.
- Proforma, ticari fatura ve paketleme listesinde amaç ve sonraki işlem açıklanır. Geniş ürün tablosu düzenlenebilir kartlara dönüştürüldü. HS/GTİP, birim ağırlık ve seri numaraları; ek taşıma alanları; görünüm ve notlar gerektiğinde açılır. Kapalı bölümlerin değerleri korunur; bağlantıya veya zorunlu alan hatasına gidildiğinde bölüm kendiliğinden açılır.
- Belge özeti alıcıyı, ürün sayısını ve tamamlanmış tutarı gösterir. Eksik miktar/fiyat sıfır toplam gibi sunulmaz; ödeme tutarları da bu durumda hesaplanmış gibi gösterilmez. Belge kaydı önizlemeye yönlendirir; taslak/kesinleştirme/revizyon farkı ve işlem bağlantısı görünürdür.
- Paketlemede gerçek kap ve kg bilgileri esas alınır; ürünün paketlere dağıtılan, kalan veya fazla miktarı anlık gösterilir. İlgili paket grubuna bağlantı bulunur. Kap adedindeki min/step uyuşmazlığı giderildi: 1 kap geçerli giriş olur. Ürün/paket içeriği değiştiğinde paketleme teyidi sıfırlanır. Tekrarlanan belge kaydetme tıklamaları aynı anda ikinci istek başlatmaz.
- Doğrulama: genel npm run verify başarılı; son değişikliklerden sonra lint/build, export-ui ve guided-forms testleri başarılı. Paketleme revizyonunda 1 kap, eksik/fazla dağılım, kapalı teknik değerlerin korunması ve bilinmeyen toplamlar için testler eklendi. Gerçek yerel tarayıcıda teklif ürün/fiyat aktarımı, adım açılması, proforma anlık toplamı ve kapalı zorunlu alana yönlenme doğrulandı; yatay taşma ve konsol hatası görülmedi. Tarayıcı denemesi belge kaydetmeden sonlandırıldı.
- Canlı veri aktarımı veya yayınlama yapılmadı. Önceki raporlar ve sunucu tarafındaki yetki, şirket, kesinleştirme ve fiziksel miktar kontrolleri korunur.


### 28 Aralık — firma yanıtına göre D/A vade başlangıcı

- Yeni D/A şablonu ve gerçek ödeme yöntemi, evrakın alıcının bankasında görüldüğü/ibraz edildiği PRESENTATION tarihini esas alır. Bankaya ulaşma (BANK_RECEIPT), B/L ve kabul (ACCEPTANCE) ayrı olaylar olarak korunur; bu tarihler birbirine kopyalanmaz. D/A seçimine geçerken farklı başlangıca ait eski tarih temizlenir; gün sayısı ve yüzde korunur.
- D/A için 30/60/90 veya elle girilen gün sayısı gerçek görülme tarihine takvim günü olarak eklenir. Tarih bilinmiyorsa vade beklemede kalır. Firma tarafından belirtilen 3–5 günlük tahsilat farkı otomatik tolerans veya vade ötelemesi değildir; beklenen tahsilat alanında ayrıca izlenebilir.
- İngilizce yeni D/A açıklaması örneği: 100% Documents against acceptance (D/A), 30 days after sight of documents at the buyer’s bank. Teklif ve ihracat belge üretimi aynı ortak koşul oluşturucusunu kullanır. Ödeme yüzdeleri, vadeler ve kullanıcı açıklaması düzenlenebilir; D/P at sight sıfır gün kuralı ve evrak mukabili bankaya ulaşma kuralı değişmez.
- Yeni/yenilenen D/A koşullarında yanlış olay seçimi sunucuda da reddedilir. Geçmiş sözleşmelerin kaydedilmiş ödeme planları ve vadeleri otomatik dönüştürülmez. Farklı başlangıçlı eski D/A planları rapor ve sipariş detayında kontrol uyarısı verir; düzeltme mevcut gerekçeli revizyon akışındadır.
- Testler: 30/60/90 günlük kesin vade, bilinmeyen başlangıç ve sonradan tarih girişi, yanlış olay reddi, yöntem değişiminde tarih temizleme, tutar/yüzde esnekliği, eski vade ve muhasebe kayıtlarının korunması.


### 28 Aralık — yurt içi revizyonda sipariş dışı cari ödeme payı

- Yurt içi ödeme planı siparişin kalan tutarını aşıyorsa, fazla kısmın önceki/diğer cari borçlara uygulanması ve borçtan artanın alacak/avans kalması açıkça onaylanabilir. Eksik tutarlı plan ve onaysız fazla plan reddedilir; yurt dışı ödeme kuralları genişletilmez. Nakit, kart, havale, evraksız alacak, çek, senet ve bunların aynı plandaki bileşimleri ortak hesaplamayı kullanır.
- 6.600.000 TL ürün toplamı + 50.000 TL önceki dönem borcu örneğinde, 6.650.000 TL nominal üç çek korunur. Sipariş dışı pay vade satırında ayrı tutulur; çek fiziksel olarak bölünmez. Sipariş tutarı ve satış raporu artmaz. Yeni plan isteği ve onay tek başına muhasebe hareketi/tahsilat yaratmaz; gerçek ödeme veya evrak teslimi mevcut akıştan kaydedilir.
- Yeni tahsilatta seçilen vadeyi aşan nakit/kart/havale tutarı ayrıca onaylanabilir. Vade yalnızca kalan payı kadar kapanır; fazla kısım cari bakiyeye uygulanır. İptalde tam tahsilat ters kaydedilir, vade yalnızca kendisine uygulanmış tutar kadar açılır. Kuruşlu/kısmi ödemelerde önce sipariş payı tamamlanır; önceki bir kısmi tahsilat iptal edilse de sonraki dağılım korunur.
- Sipariş finansal özeti, önceki/diğer borca ayrılan payı siparişe ait ödeme/alacak gibi saymaz. Çek/senet teslimi, banka tahsili ve ters hareketler aynı dağılımla izlenir; banka tahsilinde cari ikinci kez düşmez. Tam ödenmiş nakit/kart siparişinin ödeme yöntemi revizyonda değişse de başlangıçtaki gerçek tahsilat unutulmaz.
- Fazla pay onay incelemesi, gerekçeli denetim kaydı, revizyon geçmişi, sipariş formu, açık vade ve nakit/kart/havale tahsilat geçmişinde görünür. Mevcut fiziksel evrak/ödenmiş satırlar değiştirilmez. Eski kayıtların payı varsayımla geri dönük dağıtılmaz; yeni sütunların varsayılanları mevcut borç/alacak hareketlerini değiştirmez.
- Test: tests/domestic-excess-payments.mjs. Gerçek üç çek örneği, onay öncesi/sonrası finansal değişmezlik, fiziksel teslim ve bankada tahsilde tek cari etki, çoklu nakit/kart/havale, onaysız fazlanın reddi, vade üstü tahsilat ve iptali, tam ödenmiş siparişte eski borç planı ve sonraki revizyon, kuruşlu kısmi ödeme/iptal, tekrar migration ve yabancı anahtar kontrolleri. Genel npm run verify başarılı; mevcut şirket/bölge/yetki, rapor, onay, yurt dışı ve evrak testleri de geçti.
- Canlıya yayınlama veya yerel test verisini canlıya taşıma yapılmadı.


### 28 Aralık — gönderilen proforma görünümüne dönüş

- Proforma çıktısı kullanıcı tarafından verilen EVRO STIL DOO / ÇELMAK ve AGRICORP / ÇELPA PDF örnekleriyle görsel karşılaştırılarak yeniden düzenlendi. İki örnek de A4 dikeydir. Yeni çıktı mavi başlık/tablo, firma logosu ve bilgi bloğu, Bill to / Contact Person, ürün tablosu, toplamlar ve altta şeritli ödeme/teslim/banka alanlarını kullanır. Genel kırmızı/yatay proforma görünümü kaldırıldı. Ticari fatura ve paketleme render akışı değiştirilmedi.
- Her şirket için örnekteki üst logo kullanılır. Eski kaşe/imza aktarılmaz. ÇELPA PDF içindeki logonun renk dönüşümü doğru görüntüden alınarak doğrulandı. Yeni belgedeki firma, alıcı, ürün, fiyat, adres ve banka verileri kayıtlı payload’dan gelir; örneklerin eski ticari verileri sabit yazılmaz.
- Miktarlar ve tutarlar örneklerdeki ondalık biçimine göre gösterilir. Bilinmeyen miktar için 1 veya sıfır toplam varsayılmaz. Görsel/HS/seri no tercihleri, uzun açıklamalar, çok sayıda ürün ve belgeye özel notlar korunur. Uygulamaya ait dosya/revizyon bilgileri müşteriye giden belge başlığına eklenmez.
- Kayıtlı HTML sürümleri sessizce yeniden yazılmaz. Önceki şablondaki güncel proformada yetkili kullanıcıya Şablon görünümünü güncelle düğmesi sunulur. Ortak onay/gerekçe akışı ve sunucunun sürüm kontrolüyle aynı içerikten yeni taslak revizyon oluşur; eski ve kesinleşmiş sürüm korunur.
- Testler: yeni proforma-template testi, belge API/sürüm/finansal değişmezlik testi, export-ui yetki ve eski şablon geçişi testi. Tarayıcıda iki şirket logosu, kaynak düzen, 100 ürün ve isteğe bağlı sütunlarda taşmama kontrol edildi. Lint ve derleme doğrulandı. Gerçek cari/sipariş/belge verileri test amacıyla kaydedilmedi; canlıya yayınlanmadı.

### Export template and direct proforma review
- All six CELMAK/CELPA proforma, commercial invoice and packing variants use the supplied portrait blue document style and company logos. Existing saved HTML remains immutable; explicit layout refresh creates a new revision.
- Direct proforma dossiers need no quotation or order. Active catalog items are revalidated by the server; first manually entered price needs no source-price override. Commercial invoice and packing retain order/shipment validation. Documents never post finance.
- Quote lines offer catalog default, chosen product photo or no photo, with a visible preview. Foreign-product photo IDs are rejected; previously selected archived images remain available on revision.
- Actual package counts and total group weights remain separate; packing has no price columns. No local business database or test orders are deployed.

### Supplied layouts and stale draft previews
- Quotations now use the supplied Word layout: original CELMAK logo, matching CELPA logo, company/address/contact buyer block, picture/description/model/price rows, selected payment/delivery notes and company-specific legal footer.
- Fixed the old-logo-less draft symptom: current unissued legacy drafts receive a read-only current-layout preview; immutable stored HTML is retained. Issuing that shown preview atomically adds an audited layout revision before issue, so the issued PDF cannot revert to the old layout. Issued/historical/cancelled snapshots remain unchanged.
- Packing follows the original column structure, with actual shared packages recorded once in the group table and serials below the product list. No signature/stamp, bank account, old recipient or old amounts are copied from sample documents.
- Added plain-language order attachment instructions and a separate nine-page user guide with exact button names, order/shipment examples, package/weight examples, revisions and PDF steps.

### Packing bank field and weight review
- Bank selector follows the document's show-bank option. Default packing no longer displays an irrelevant empty bank list; optional bank display and financial documents retain account validation and clear currency-specific setup guidance.
- Packing preflight now reports product/group net inconsistencies, gross-under-net values, missing technical net weights, incorrect quantity allocation and missing group content, linking each issue to its editable section.
- Packing output/live summary use actual package net totals, while separately retaining calculated product net values for consistency checks. Existing saved source values and issued snapshots are unchanged; the new packing layout marker refreshes current draft previews only.
- Updated detailed guide to emphasize direct proforma without quote/order, optional bank use, and the exact 2 kg versus 132 kg test mismatch example.

### Export process tracking and new-record company selection
- Added explicit required CELMAK/CELPA selection to the new export form. Company-specific buyer/order requests and writes use that selection; no reliance on the hidden global selector. Quote/order source company stays locked. Direct proforma and existing-order starts are separate and clearly described as system records rather than computer file uploads.
- Added process overview and Process tracking tab, next-step filter, per-record quote/proforma/order/commercial invoice/shipment/packing list states, exact current-draft links, read-only actions, and planned-versus-delivered distinction. Existing commercial/shipment preparation remains parallel; quote is optional.
- Order detail now lists its source quote, related proforma/commercial/packing documents, shipments and tracking records, including historical documents after shipment. Exact source-quote/version related records can be discovered without matching merely by customer; restricted spare responsibility cannot see mixed export records.
- Converting the exact source quote automatically adds the order to compatible same-company/customer/currency export records owned by the actor (or administrator), with audit, inside the existing transaction. No duplicate financial posting.
- Existing customer databases, local test records, report routes and issued document snapshots remain untouched. Regression tests cover company/context isolation, automatic source linking, stale and cancelled states, and actual step navigation.

### Easy product technical entry
- Added Product cards / HS-kg menu and searchable main-product/spare-part directory, category and missing HS/net-kg filters, explicit reference unit weights and one-click technical shortcuts.
- Product cards expose HS, net/gross kg, dimensions, unit, English name and photos using existing audited/permission-checked technical editing. Unsaved changes are guarded; photo actions cannot discard pending technical fields; save refreshes the displayed unit and success message.
- Clarified that proforma can precede or follow the order and that preparing a shipment record is distinct from physical dispatch; packing is prepared once actual packages are known, before goods leave.

### 29 Aralık — teslim öncesi ek kontrol

- Süreç takibi, kesinleşmiş packing listlerin kapsadığı sevkiyatları ayrı izler. İlk gönderinin belgesi daha sonraki gönderiyi tamamlanmış saymaz. Yeni gönderide eksik packing list varsa sonraki adım yeniden paketlemeye yönlenir. İptal edilmiş sevkiyatlar kapsam dışıdır; taslak belge, kesinleşmiş belge yerine geçmez. Mevcut belge içerikleri/finans hareketleri değiştirilmez.
- Sipariş ekleme ekranlarında yükleniyor/hata/gerçekten boş liste durumları ayrıldı. Liste hatalı veya yüklenirken ekleme düğmesi kapalı; devam eden eklemede seçimler korunur. Eski bağlantıda kaynak sipariş var ama şirket parametresi yoksa zorunlu şirket seçimi artık kilitlenmez.
- Ürün teknik değişiklik onayında net/brüt kg, ölçüler ve HS kodunun önceki/yeni değerleri gösterilir. Önizleme verisi yalnızca onay ekranında kalır, API yazma isteğine gönderilmez. Denetim kaydı gerçek eski teknik değerleri güncellemeden önce alır. Ağırlık hatası kullanıcıya açıkça açıklanır; alan uzunluk/sayısal üst sınırları sunucuyla uyumludur. Görüntüleme yetkisinde düzenleme yapılamayacağı açıklanır.
- Ek regresyonlar: çoklu/kısmi sevkiyat belge kapsamı, iptal/draft/read-only durumları, onay önizlemesinin HTTP isteğinden ayrılması, teknik denetim kaydı eski/yeni değerleri, eski bağlantıda şirket seçimi, yükleme hatasının boş liste gibi sunulmaması.
- Kontroller ayrı geçici veritabanlarında çalışır. Canlı veritabanına erişilmedi, canlı cariler silinmedi ve yerel deneme siparişleri taşınmadı. Yerel tarayıcı oturumu giriş ekranında olduğundan, oturum gerektiren ekranların bu turdaki doğrulaması izole UI testleri ve API testleriyle yapıldı.

- Belge hazırlama kartları, daha yeni kesinleşmiş bir belge olsa da önce tamamlanmamış taslağı açar; süreç göstergesiyle çelişmez. Süreç görünümünde yinelenen sonraki-adım metni/düğmesi kaldırıldı.

- Aynı kapsam kontrolü commercial invoice için miktar bazında eklendi: kısmi ticari fatura veya sonradan eklenen siparişin faturalanmamış miktarı süreç takibinde görünür; belge sayısı tek başına tamamlandı sayılmaz.

- Son doğrulama: npm run verify başarıyla tamamlandı (tip kontrolü, lint, tüm otomatik testler, üretim derlemesi ve derlenmiş katalog/görsel çalışma testi). Son değişikliklere ait export-ui, export-documents, export-journey ve değişiklik onayı regresyonları da geçti.

### Tekliften siparişe geçişte gerekçe yönlendirmesi
- Sipariş özetindeki gerekçe uyarısı, doğrudan ilgili kutuyu görünür hale getirip odaklayan düğmeye dönüştürüldü. Kapalı üst bölümler açılır; düğme formu göndermez. Gerekçe kutusu belirgin odak görünümü ve örnek açıklama içerir. Mevcut gerekçe zorunluluğu ve sipariş kaydı kuralları korunur.
- Yönlendirmede iç içe kapalı bölümlerin açılması, alanın görünür olması ve klavye odağının aktarılması regresyon testiyle doğrulandı; teklif aktarım testleri ve tip kontrolü geçti.

### Ürün teknik kartlarının yurt dışı kapsamı ve yeni kullanım rehberi
- Teknik kart dizini yurt dışı kapsamına yönlenir; yurt içi kapsamda teknik düzenleme ve kısayollar gösterilmez. Menü adı Yurt dışı ürün kartları / HS-kg olarak ayrıldı. Yurt içi hesapların technical/photo düzenleme API erişimi engellenir. Ortak ürün kataloğu, ürünün temel detayları, sipariş ve bayi/model raporu bağlantıları korunur.
- Yurt dışından ürün detayına geçişte bölge parametresi korunur; teklif/ihracat belgelerinin ürün bağlantıları doğru yurt dışı teknik karta açılır. Eski /urunler bağlantısı doğru kapsamla açılabilir.
- Yeni 12 sayfalık rehber: ön hazırlık, fotoğraflı teklif, müşteri dönüşü/revizyon, gerekçe alanına yönlenme, teklifsiz proforma, otomatik/manuel bilgiler, mevcut sipariş ekleme, commercial invoice, kısmi sevkiyat, packing list, süreç takibi ve PDF/sürüm kullanımı. Kap ve kg örnekleri ile ilk adımdan teslim takibine kadar uygulamalı örnek içerir.

### Büşra hesabı — yurt içi yedek parça sorumluluğu
- busra@celmak.com için SALES / DOMESTIC / SPARE_PART politikası eklendi. Mevcut hesap ve parola korunur; kapsam değiştiğinde eski oturumları kapatılır. Geçiş gerekçeli sistem denetim kaydı oluşturur ve tekrar başlangıçta yeni kayıt üretmez.
- Ana mamul siparişleri/model raporu, yurt dışı cariler/siparişler/teklif-ihracat belgeleri, yalnızca tedarikçi olan cariler ve yönetici/onay ekranlarına erişim engellenir. Yurt içi yedek parça siparişleri, ilgili raporlar, sorumlu olduğu siparişin tahsilat ve sevkiyatı mevcut profil kurallarıyla kullanılabilir.
- Cari hesap ortak kalır; bakiye ve ekstre, yedek parça için ayrı bir finansal hesap gibi bölünmez. Yetki dışındaki sipariş detayları açılmaz. Diğer hesaplar, özellikle Çiğdem yönetici hesabı, değiştirilmez.
- İzole regresyon: hesabın politika geçişi, parola/diğer yöneticilerin değişmezliği, oturum kapatma ve migration idempotansı, yerel parça satışı/tahsilatı/sevkiyatı, ana mamul ve ihracat API reddi. Yerelde sadece ilgili hesap güncellendi; cari bakiyeleri ve muhasebe hareketleri karşılaştırılarak korunduğu doğrulandı.

- Büşra yetki değişikliği sonrası npm run verify tamamlandı: tip/lint, tüm testler, üretim derlemesi ve derlenmiş katalog çalışma kontrolü başarılı.

### 30 Aralık — avansı sıfırlarken 0 değerinin boş sayılması
- Üretim geri bildirimi: avans düzenlemede 0 yazılıp gerekçe alanına geçildiğinde ortak MoneyInput odak dışı biçimlendirmesi sıfırı boş metne çeviriyordu; required alan tarayıcı tarafından boş sayılıyordu. Sunucu zaten sıfır hedefi kabul ediyordu.
- Sıfırın geçerli olduğu bakiye düzeltme alanlarına showZero eklendi: avans hedefi, mevcut devir/açılış düzeltmesi. Sıfır artık gerçek input değeri olarak kalır. Diğer tutarların varsayılan davranışı ve pozitif tutar zorunlulukları korunur. Gerekçe, işlem onayı, yetki ve eski bakiye kontrolü değişmez.
- İzole API testi, Serkan benzeri yurt içi yöneticiyle 15.580.225 TL avansın sıfırlanmasını, tahsilat/sipariş kayıtlarının korunmasını, tek fark hareketi ve denetim kaydını, tekrar/stale işlemlerin reddini, avans olmayan borcun sıfırla kapatılamamasını ve sonraki eski dönem kaydını doğrular. Yeni miktar girişi sıfır olan gerçek para tahsilatı değildir.
- Gerçek tarayıcıda yalnızca taklit API kullanan izole formda 0 yazma, odaktan çıkma, gerekçe yazma ve kaydetme doğrulandı: input value=0, validity.valueMissing=false ve sayısal amount=0 gönderimi. Canlı veya yerel müşteri bakiyesi değiştirilmedi.
- Avans düzeltmesi mevcut eski dönem devir kaydını değiştirmez veya silmez; bunlar ayrı, izlenebilir kayıtlardır. Bu hata için sunucunun finansal işlem mantığı değiştirilmedi.

- Son kontrol: npm run verify (tip, lint, tüm testler, üretim derlemesi ve üretim katalog çalışma kontrolü) başarılı. Düzeltme henüz canlıya yayımlanmadı.

# Yurt dışı ve yedek parça sorumluları

Güncelleme: 11 Aralık 2026. Bu belge son teslim sürümündeki kullanıcı kurulumu ve yetki kurallarını açıklar.

| Hesap | Profil |
|---|---|
| busra@celmak.com | Yedek parça sorumlusu |
| bulent@celmak.com | Yurt dışı sorumlusu |

Yerel hesaplar oluşturuldu. Her ikisinde ilk girişte parola değişimi zorunludur. Geçici parola kaynak koduna eklenmez. Yerel SQLite kullanıcıları Git ile canlıya taşınmaz.

## Canlı kurulum

Önce yeni sürümü başlatın; veritabanı şeması uygulama başlangıcında güncellenir. Ardından aşağıdaki işlemi aynı kalıcı veritabanı üzerinde bir kez çalıştırın.

Docker kullanılıyorsa sunucuda:

```bash
read -s -p 'Geçici parola: ' CELMAK_RESPONSIBLE_INITIAL_PASSWORD
echo
export CELMAK_RESPONSIBLE_INITIAL_PASSWORD
docker exec -e CELMAK_RESPONSIBLE_INITIAL_PASSWORD celmak node scripts/provision-responsible-users.mjs
unset CELMAK_RESPONSIBLE_INITIAL_PASSWORD
```

Doğrudan Node kurulumunda aynı ortam değişkenini belirleyip uygulama dizininde `npm run provision:responsible` çalıştırın. `DATA_DIR` uygulamanın kullandığı kalıcı veri dizini olmalıdır.

Windows PowerShell ile doğrudan Node kurulumu:

```powershell
# Önce uygulama klasörüne geçin ve DATA_DIR değerini çalışan uygulamayla aynı ayarlayın.
$initialPassword = Read-Host 'Geçici parola' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($initialPassword)
try {
    $env:CELMAK_RESPONSIBLE_INITIAL_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    npm run provision:responsible
    if ($LASTEXITCODE -ne 0) { throw 'Kullanıcı kurulumu başarısız.' }
} finally {
    Remove-Item Env:CELMAK_RESPONSIBLE_INITIAL_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $initialPassword.Dispose()
}
```

Kararlaştırılan geçici parolayı parola istemine girin; başına iki nokta eklenmez. Parola bu belgeye veya Git deposuna yazılmaz. Komuttan önce kalıcı veritabanının yedeğini alın. Git push yalnızca kodu taşır; canlı hesapların oluşması için bu kurulumun canlı veritabanında çalıştırılması gerekir.

Kurulumdan sonra her hesapla ayrı giriş yapın: ilk giriş zorunlu parola değiştirme ekranına gitmelidir. Kullanıcı kendi yeni parolasını belirledikten sonra normal ekranlara erişebilir. Mevcut hesap için komutu tekrar çalıştırmak parolayı sıfırlamaz veya yeniden ilk giriş zorunluluğu getirmez.

Komut tekrar çalıştırılırsa mevcut hesapların parolalarını değiştirmez. Aynı e-posta başka bir rol/profilde mevcutsa üzerine yazmaz. Geçmişte sorumlusu atanmamış yurt dışı siparişlerini Bülent'e; kalan yurt içi yedek parça siparişlerini Büşra'ya atar. Finansal tutarları değiştirmez.

## Yetki davranışı

- Bülent yurt dışı siparişlerini, Büşra yedek parça siparişlerini görüntüler ve oluşturur.
- Yeni yurt dışı ve yedek parça siparişleri kayıtta kesinleşir; yönetici onayına gönderilmez. Yurt içi ana mamulde mevcut onay akışı korunur. Onay kuralı siparişin oluşturulduğu anda kaydedilir; cari bölgesi veya ürün türü sonradan değiştiğinde geçmiş kural otomatik değişmez. Eski onay kayıtları ve bekleyen onaylar korunur.
- Kapsam içindeki siparişlerin revizyonu, ödemesi, tahsilatı ve sevkiyatı yapılabilir. Ortak siparişin ödeme/içerik değişikliği atanmış sorumluya aittir.
- Yurt dışı yedek parça siparişini iki profil de görür. Atanmış sorumlu veya yönetici sipariş detayından sorumluluğu aktarabilir.
- Aktarım yeni sorumluya bağlantılı bildirim gönderir. Siparişe bağlı ödeme ve sevkiyat işlemleri de yeni sorumluya geçer. Eski sorumluda ilgili işlem düğmeleri gösterilmez; eski açık ekrandan gönderilen istekler de sunucuda reddedilir. Genel cari bakiye düzeltme yetkisi, ortak hesap üzerinde ayrıca geçerlidir.
- İlgili müşteri carisinde açılış bakiyesi ve bakiye düzeltmesi yapılabilir; aynı açılış ikinci kez girilemez. Ortak cari bakiyesi tüm sipariş türlerini kapsar. Saf tedarikçi hesapları bu profillerin kapsamında değildir.
- Genel cari ekstre, ortak bakiye için tüm finansal hareketleri gösterir. Kapsam dışı siparişe ödeme/revizyon bağlamak API'de engellenir.
- Kullanıcı yönetimi, genel ayarlar, test/gerçek sınıflandırması, ciro ve finansman işlemleri verilmez.
- Profiller Kullanıcılar ekranından değiştirilebilir. Profil değişince eski oturumlar kapatılır; ekran kutucuklarıyla profil sınırı aşılamaz.

Doğrulama: 27 test komutu, tür kontrolü, lint ve üretim derlemesi geçti; ayrıca iki yerel hesabın ilk girişte zorunlu parola ekranına yönlendiği arayüzde kontrol edildi. Kullanıcıların belirleyeceği yeni parolalar girilmedi. Bu doğrulama, canlı hesapların kurulduğu anlamına gelmez.

Kapsam dışı sipariş/sevkiyatlara yönlendiren bağlantılar ortak cari ekstresinde ve bildirimlerde gösterilmez; ortak bakiyeyi açıklayan hareket tutarları görünmeye devam eder. Sorumlu profiller mevcut müşteri/tedarikçi çift sınıflandırmasını koruyarak iletişim bilgisi düzenleyebilir; tedarikçi sınıfı ekleyip kaldıramaz.

Teslimde sipariş ve sevkiyat PDF formları kullanılır. Resmî e-Fatura/e-İrsaliye gönderimi sağlayıcı seçilene kadar kapsam dışındadır.

## Bakiye düzeltmesi ve dövizli avans

Bakiye düzeltmesi tahsilat değildir. Para gerçekten geldiyse tahsilat kaydedilir. Elle düzeltmede mevcut bakiye, yeni bakiye, fark ve gerekçe gösterilir; eski hareketler silinmez.

Genel cari avansı TL üzerinden izlenir; EUR/USD için ayrı bir döviz cüzdanı oluşturulmaz. Dövizli tahsilat, tahsilatın kayıtlı kuruyla TL alacak yaratır. Siparişte kullanılan avans ise siparişin kayıtlı işlem kuruyla TL bakiyeden mahsup edilir. İlk tahsilatın tutarı, para birimi ve kuru korunur. Sipariş detayında ve PDF'te kullanılan avansın TL karşılığı ile sipariş kuru gösterilir.

Örnek: 100 EUR ödeme × 40 = 4.000 TL avans; 80 USD sipariş × 45 = 3.600 TL mahsup; kalan ortak avans 400 TL. Aynı 3.600 TL ikinci bir siparişte tekrar kullanılamaz. Kullanılabilir bakiye, cari kayıtların işlendiği yazma işlemi içinde tekrar kontrol edilir.

Ek regresyonlar: cari bölgesi değişen eski siparişin onay kuralının korunması, bekleyen onayların tekrar migration ile bozulmaması, sorumluluk aktarımı sonrası ödeme/sevkiyat yetkileri ve bildirimi, planlanmış sevk miktarının altına revizyonun reddi, EUR tahsilatından USD siparişine TL mahsup ve ikinci kullanımın reddi.

# Kurulum — Kendi Sunucunuz (Docker, Webmin/Linux)

Uygulama **tek bir servistir**: aynı süreç hem arayüzü (`dist/`) hem de API'yi
(`/api`) yayınlar, veriler gömülü **SQLite** olarak kalıcı bir volume'de tutulur.
Önüne bir Nginx reverse proxy ve HTTPS koyulur.

Önerilen yol **Docker Compose**'tur (aşağıda). Docker'sız doğrudan kurulum için
en sondaki *Alternatif* bölümüne bakın.

Hazır dosyalar: `Dockerfile`, `docker-compose.yml`, `deploy/celmak.env.example`,
`deploy/nginx-celmak.conf`.

---

## A. Docker Compose ile kurulum (önerilen)

### 1. Docker'ı kurun

```bash
# Docker Engine + Compose (Debian/Ubuntu resmi script)
curl -fsSL https://get.docker.com | sudo sh
sudo systemctl enable --now docker
docker --version && docker compose version
```

> Node sürümü, SQLite derlemesi gibi dertler yoktur — hepsi imajın içindedir
> (Node 24 tabanı). Webmin tarafında host Nginx'i Webmin yönetmeye devam eder;
> konteyneri aşağıdaki komutlarla ya da (kuruluysa) Webmin'in Docker modülüyle
> yönetirsiniz.

### 2. Kodu alın ve ortam değişkenlerini girin

```bash
sudo git clone https://github.com/bcilak/celmak-satis-pazarlama.git /opt/celmak
cd /opt/celmak

cp deploy/celmak.env.example deploy/celmak.env
nano deploy/celmak.env      # alan adınızı doldurun (WEBAUTHN_*, WEB_ORIGIN)
chmod 600 deploy/celmak.env
```

`DATA_DIR`, `PORT`, `NODE_ENV` değerleri Compose tarafından konteyner içinde
sabitlenir; env dosyasında asıl doldurmanız gerekenler **alan adı** satırlarıdır.

### 3. Başlatın

```bash
docker compose up -d --build
docker compose ps              # durum: healthy olmalı
docker compose logs -f         # canlı log
curl -s http://127.0.0.1:8090/api/health   # {"status":"ok","database":"sqlite"}
```

Uygulama yalnızca `127.0.0.1:8090`'e yayınlanır (dışarıya kapalı) — dış erişim
sonraki adımdaki Nginx üzerinden olur.

### 4. Güncelleme

```bash
cd /opt/celmak && git pull
docker compose up -d --build   # yeniden derler ve kesintisize yakın değiştirir
```

Veriler `celmak-data` adlı Docker volume'ünde kalır; güncellemede silinmez.

### 5. Yedekleme

SQLite WAL kullanır. Çalışan sistemde yalnızca `celmak.db` dosyasını kopyalamayın;
son işlemler WAL dosyasında kalabilir. Tutarlı ve bütünlüğü doğrulanmış yedek oluşturun:

```bash
docker compose exec app npm run backup
```

Dosya `/data/backups` altında oluşturulur. Çıktıdaki dosya adını kullanarak
konteynerden dışarı alın:

```bash
docker cp celmak:/data/backups/DOSYA_ADI.db ./DOSYA_ADI.db
```

Docker olmadan: `npm run backup` veya `npm run backup -- /hedef/yedek.db`.
`DATA_DIR` gerçek veritabanı klasörünü göstermelidir. Mevcut yedeklerin üzerine yazılmaz.
Yedekleri sunucu dışında da saklayın. Geri yükleme sırasında uygulamayı durdurun;
veritabanını, WAL ve SHM dosyalarını çalışan uygulama altında değiştirmeyin.

---

## B. Nginx reverse proxy + HTTPS (her iki yöntemde ortak)

```bash
sudo cp deploy/nginx-celmak.conf /etc/nginx/sites-available/celmak.conf
sudo ln -s /etc/nginx/sites-available/celmak.conf /etc/nginx/sites-enabled/
# server_name değerini alan adınızla değiştirin
sudo nginx -t && sudo systemctl reload nginx
```

HTTPS sertifikası:

- **Webmin ile:** *Servers > Nginx Webserver* ya da Let's Encrypt aracıyla alın.
- **certbot ile:** `sudo certbot --nginx -d celmak.ornekalanadi.com`
  (443 bloğunu ve 80→443 yönlendirmesini otomatik ekler).

> Uygulama `trust proxy` açık geldiği için proxy arkasındaki HTTPS'i doğru
> algılar; Secure/HttpOnly çerezler bu sayede düzgün çalışır.

---

## C. Yayına almadan önce (zorunlu)

İlk üretim kurulumunda `deploy/celmak.env` dosyasında en az 12 karakterlik
`BOOTSTRAP_PASSWORD` tanımlayın. Sabit demo parolası üretim kurulumunda kullanılmaz.
Mevcut veritabanlarındaki demo parolasını kullanan hesaplar ilk girişte parola değiştirmeye yönlendirilir.
Parola sıfırlama e-posta entegrasyonu bağlı değilken yönetici geçici parola verebilir.


- **Tüm başlangıç/demo parolalarını değiştirin.** `Celmak!2026` ortak demo
  parolası ve demo hesaplar canlıya taşınmamalıdır.
- **Bildirimler uygulama içindedir:** onaya gönderilen sipariş, onay/ret/düzeltme
  sonucu ve revizyonlar üst çubuktaki bildirim zilinde görünür; e-posta gönderilmez.
  Parola sıfırlama bağlantısı uygulama loguna (`docker compose logs`) yazılır.
- **`celmak-data` volume'ünü düzenli yedekleyin** — tüm veri oradaki `celmak.db`
  dosyasındadır.
- **Satınalma tedarikçi aktarımı (isteğe bağlı):** Cariler ekranındaki
  "Satınalmadan tedarikçileri çek" işlevi için env dosyasına iki değer girin:
  - `PURCHASING_API_URL` — satınalma uygulamasının adresi. Satınalma aynı
    sunucuda çalışıyorsa `http://127.0.0.1:5002`, değilse
    `https://celmaksatinalma.altikodtech.com.tr`. Bu uygulama Docker
    konteynerinde çalışıyorsa `127.0.0.1` konteynerin kendisini gösterir; bu
    durumda HTTPS adresini kullanın.
  - `PURCHASING_API_KEY` — satınalma tarafında tanımlı API anahtarıyla aynı değer.
    Yalnızca sunucuda kullanılır, tarayıcıya gönderilmez; env dosyasını gizli tutun.

  İkisinden biri boşsa işlev kapalıdır ve ekran bunu kullanıcıya söyler. İşlemi
  yalnızca yönetici ve muhasebe rolleri yapabilir; cari bakiyeleri, risk limiti,
  vade ve hareketler bu aktarımda hiç değişmez. Eşleşen caride yalnızca boş alanlar
  doldurulur; dolu bilgilerin (ünvan dahil) üzerine yazılmaz. Yalnızca cari kodu aynı olan
  cariler otomatik eşleştirilmez, kullanıcıya sorulur. Gerekli tablo uygulama açılışında
  otomatik oluşturulur. Değeri girdikten sonra uygulamayı yeniden başlatın
  (`docker compose up -d` veya `systemctl restart celmak`).

---

## D. Giriş kontrolü

Alan adınıza tarayıcıdan girin; `/api/auth/login` isteği `200` dönmeli ve
`celmak_session` adlı Secure/HttpOnly çerez oluşmalıdır. `/api/health`
`{"status":"ok"}` döndürüyorsa servis ayaktadır.

---

## Alternatif: Docker'sız (systemd ile doğrudan)

Docker kullanmak istemezseniz uygulamayı doğrudan Node ile çalıştırabilirsiniz.
**Node.js 22.5+** (tercihen 24) gerekir.

```bash
# Node 24 (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt-get install -y nodejs
# Kullanıcı ve dizinler
sudo useradd --system --home /opt/celmak --shell /usr/sbin/nologin celmak
sudo mkdir -p /opt/celmak /var/lib/celmak/data /etc/celmak
sudo chown -R celmak:celmak /opt/celmak /var/lib/celmak
# Kod + derleme
sudo -u celmak git clone https://github.com/bcilak/celmak-satis-pazarlama.git /opt/celmak
cd /opt/celmak && sudo -u celmak npm ci && sudo -u celmak npm run build
# Ortam değişkenleri
sudo cp deploy/celmak.env.example /etc/celmak/celmak.env   # DATA_DIR=/var/lib/celmak/data, alan adı
sudo chmod 600 /etc/celmak/celmak.env && sudo chown celmak:celmak /etc/celmak/celmak.env
# systemd servisi
sudo cp deploy/celmak.service /etc/systemd/system/celmak.service
sudo systemctl daemon-reload && sudo systemctl enable --now celmak
sudo systemctl status celmak
```

Ardından yukarıdaki **B** (Nginx) ve **C** (yayın öncesi) bölümlerini uygulayın.
Güncelleme: `git pull && npm ci && npm run build && sudo systemctl restart celmak`.

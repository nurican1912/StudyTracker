<img src="src-tauri/icons/app-icon.svg" alt="" width="96" height="96">

# StudyTracker

Windows için sade, **tamamen yerel** bir çalışma-takip masaüstü uygulaması.
Bir kronometre (düz ve odak-kilitli), her zaman arka planda dönen bir kullanım
takipçisi, günlük log + notlar, günlük hedef, geçmiş grafikleri, köşede duran
mini widget ve system tray.

Bu bir **yardımcı araç**, bir bekçi değil: seni azarlamaz, engellemez, suçluluk
üretmez. Hesap yok, sunucu yok, senkron yok — veriler yalnızca senin
bilgisayarında kalır.

> 🇬🇧 For English: **[README.md](README.md)**
> (Uygulama arayüzü hem Türkçe hem İngilizce; Ayarlar sekmesinden değiştirilir.)

![StudyTracker — Günlük Log](docs/screenshot.png)

---

## Özellikler

- **Düz kronometre** — manuel başlat/durdur/sıfırla, duvar saati sayar.
- **Odak-kilitli kronometre** — sadece senin belirlediğin "study" uygulamaları
  önplandayken sayar; başka bir uygulamaya geçince otomatik duraklar, geri
  dönünce devam eder.
- **Pasif takip (arka planda)** — hangi uygulamada ne kadar vakit geçirdiğini
  sürekli sayar; günlük log bundan beslenir.
- **Boşta (idle) tespiti** — klavye/fare belirli süre hareketsizse takip ve
  odak-kilitli kronometre duraklar; log yalan söylemez.
- **Günlük log** — bugünün study toplamı + uygulama kırılımı (study / study-dışı
  ayrık gösterilir), serbest not alanı, günlük hedef ve ilerleme çubuğu.
- **Geçmiş / grafik** — günlük study süresi (bar) ve haftalık trend (çizgi),
  QtCharts ile.
- **Manuel düzeltme** — yanlış sayılmış süreyi düzenle, sil veya elle süre ekle.
- **Mini widget + system tray** — pencereyi kapatınca uygulama kapanmaz, tray'e
  iner ve arka planda çalışmaya devam eder; köşedeki mini widget aktif süreyi
  gösterir.
- **Türkçe / İngilizce arayüz** — Ayarlar sekmesinden anında değişir.

Her kullanıcı **kendi boş defteriyle** başlar: veri ve ayarlar
`%APPDATA%\StudyTracker` altında tutulur, proje klasöründe değil.

---

## Kurulum

İki yol var. Python bilmiyorsan **Yol A** senin için.

### Yol A — Hazır `.exe` (en kolay)

1. [Releases](../../releases) sayfasından en son `StudyTracker.exe` dosyasını
   indir.
2. Çift tıkla. Python kurmana gerek yok.

> **SmartScreen uyarısı:** `.exe` imzasız olduğu için Windows ilk açılışta
> *"Windows bilgisayarınızı korudu / tanınmayan uygulama"* diyebilir. Bu
> normaldir. Devam etmek için **"Ek bilgi" → "Yine de çalıştır"** de.

### Yol B — Kaynaktan (Python bilenler için)

Gereksinim: **Python 3.11+** (kurulumda "Add Python to PATH" işaretli olsun).

```powershell
# 1) Repoyu indir (veya git ile klonla)
git clone https://github.com/nurican1912/StudyTracker.git
cd StudyTracker

# 2) Bağımlılıkları kur
pip install -r requirements.txt

# 3) Çalıştır
python main.py
```

---

## Kendi `.exe`'ni derlemek (opsiyonel)

```powershell
pip install -r requirements.txt
pip install "pyinstaller>=6.15"
pyinstaller studytracker.spec
```

Çıktı: `dist\StudyTracker.exe`. (Bu dosya repoya commit'lenmez; GitHub
Releases'e yüklenir.)

---

## Platform ve gereksinimler

- **İşletim sistemi:** Windows 10/11.
- **Kaynaktan çalıştırmak için:** Python 3.11+ ve `requirements.txt`'teki
  paketler (PySide6, psutil, pywin32).
- `.exe` için ek bir şey gerekmez.

macOS/Linux şimdilik desteklenmiyor; platforma özel kısım (önplan penceresi +
idle okuma) tek bir arayüz arkasında olduğundan ileride eklenebilir.

---

## Kullanım ipuçları

- **Study uygulamalarını seç:** "Study Apps" sekmesinden VS Code, Chrome gibi
  çalışma uygulamalarını işaretle. Bunlar hem odak-kilitli kronometreyi hem de
  günlük study toplamını belirler.
- **Kapatınca kapanmaz:** Pencerenin X'i uygulamayı tray'e indirir; kronometre
  arka planda döner. Gerçekten çıkmak için tray simgesine sağ tıkla → **Exit**.
- **Veriler nerede:** `%APPDATA%\StudyTracker\studytracker.db` ve `config.json`.
  Silersen sıfırdan başlarsın.

---

## Gizlilik

Uygulama tamamen çevrimdışı çalışır. Hiçbir veri internete gönderilmez; hesap,
giriş veya senkronizasyon yoktur. Ne yaptığın yalnızca senin makinende kalır.

---

## Lisans

[MIT](LICENSE) — ticari amaç gütmeyen, cömert ve basit lisans.

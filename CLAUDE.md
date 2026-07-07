# CLAUDE.md — Proje Bağlamı (Claude Code bunu otomatik okur)

Bu dosya, projenin sabit kararlarını ve sınırlarını tutar. Kod yazmaya
başlamadan önce **her zaman** bu dosyayı ve `SPEC.md`'yi dikkate al.
Buradaki kararlar tartışmaya kapalıdır; yeniden gündeme getirme.

---

## Ne inşa ediyoruz (tek cümle)

Windows için, **kişisel kullanımlık** bir masaüstü çalışma-takip uygulaması:
bir kronometre (düz ve odak-kilitli), her zaman arka planda çalışan bir
pasif kullanım takipçisi, günlük log + notlar, hedef, geçmiş/grafik, köşede
duran mini widget ve system tray.

Bu bir **yardımcı araç**, bir bekçi değil. Kullanıcıyı azarlamaz, zorla
engellemez, suçluluk üretmez.

## Dağıtım: GitHub'da paylaşılacak (önemli)

Bu araç kişisel kullanım için ama **GitHub'da açık paylaşılacak**: Windows'u
olan herkes indirip kurabilmeli. Bu, "çok kullanıcılı sistem" DEMEK DEĞİL —
her kişi kendi makinesinde, kendi yerel verisiyle, tamamen bağımsız bir kopya
çalıştırır. Kopyalar birbiriyle konuşmaz. Yani hesap/sunucu/senkron GEREKMEZ
(ve eklenmeyecek, aşağıdaki guardrail'lere bak). "Paylaşılabilir" burada
sadece şu üçünü ekler:

1. **Temiz ilk açılış:** paket geliştiricinin verisini içermez. İndiren kişi
   kendi boş defteriyle başlar. Bu yüzden veri kullanıcıya özel dizinde
   (`%APPDATA%` / `QStandardPaths`) tutulur, proje klasöründe DEĞİL.
2. **İki kurulum yolu:** (a) hazır `.exe` — çift tıkla çalışsın, kullanıcı
   Python kurmasın; (b) kaynaktan kurulum — Python bilenler için.
3. **Yabancının anlayacağı README + MIT LICENSE** (bkz. SPEC §10).

---

## Teknoloji (sabit)

- **Python 3.11+**
- **PySide6** — UI, system tray, frameless always-on-top mini widget, grafikler (**QtCharts**, PySide6 ile gelir, ekstra bağımlılık yok)
- **psutil** — process listesi ve isimleri
- **pywin32** — Windows'ta önplandaki pencereyi ve idle süresini okumak için
- **sqlite3** — stdlib, veri kalıcılığı
- **PyInstaller** — sonda `.exe` paketleme

Yeni ağır bağımlılık ekleme. Grafik için matplotlib/pyqtgraph'a gitme;
QtCharts yeterli. Eklemek istediğin başka bir kütüphane olursa **önce sor.**

---

## Mimarinin kalbi: Engine / UI ayrımı

Bu en kritik kural. Bozarsan her şey çöker.

- **Engine** arka planda, UI penceresinden **bağımsız** yaşar. Saniyelik
  tick'i, pencereye değil uygulamanın kendisine bağlı bir `QTimer` yürütür.
  Pencere minimize edilse, gizlense, tray'e insin — engine durmaz.
- **UI** hiçbir zaman kendi başına sayaç tutmaz. Sadece engine'in durumunu
  **okur ve gösterir.**
- **Tek doğruluk kaynağı engine'dir.** Zaman, sayaç, mod durumu tek yerde tutulur.

"Uygulamayı aşağı alınca kronometre durmasın" gereksinimi tamamen buna bağlı.

---

## Üç ayrı "zaman" — karıştırma

1. **Düz kronometre:** manuel, duvar saati sayar, odağı umursamaz.
2. **Odak-kilitli kronometre:** sadece whitelist'teki bir uygulama önplandayken sayar; başka uygulamaya (ör. Steam) geçince otomatik duraklar.
3. **Pasif takipçi (arka plan):** engine çalıştığı sürece, kullanıcı hangi modu seçmiş olursa olsun, "hangi uygulama kaç saniye önplandaydı" bilgisini sürekli sayar. Günlük log bundan beslenir.

**Pasif takipçi, gösterilen kronometreden bağımsızdır.** Kullanıcı düz
kronometre modundayken bile per-app sayaç arka planda dönmeye devam eder.

---

## Guardrail'ler — BUNLARI YAPMA

- **Pomodoro yok.** Tamamen iptal edildi. Zamanlayıcı/mola döngüsü ekleme.
- **Kilit / engelleme mekanizması yok.** Site/uygulama engelleme, hosts
  dosyası, process öldürme — hiçbiri MVP'de yok. (Aşağıdaki "gelecek sınırı"na bak.)
- **Chrome extension yok.**
- **Gamification yok:** streak, rozet, puan, seri, kutlama animasyonu — hiçbiri.
- **Bulut yok:** hesap sistemi, senkron, çoklu cihaz, giriş — hiçbiri. Tek makine, lokal.
- **Bildirim spam'i yok.** En fazla sessiz, minimal geri bildirim.

---

## Gelecek için sınır (şimdi inşa etme, sadece yolu açık bırak)

İleride bir "kilit" özelliği eklenecek (kronometre X saate ulaşana kadar
belli site/uygulamalar açılamasın). Şimdi **yapma**, ama refactor gerekmesin
diye şunları hazırla:

1. **Odak-kilitli kronometrenin biriktirdiği "üretken saniye" değerini, gün
   bazında temiz persist et.** Kilit geldiğinde "X saat doldu mu" diye bakacağı
   sayı budur.
2. Boş bir **`enforcement/`** modülü/klasörü bırak (şimdilik no-op).
3. **Pencere başlığını (window title) zaten oku ve sakla**, ama MVP'de
   filtreleme için **kullanma**. (İleride "Chrome içinde sadece belli sekmeler"
   ayrımının temeli budur.)

---

## Chrome kararı (netleşti)

Process seviyesinde sadece `chrome.exe` görünür, hangi sekmede olunduğu
görünmez. MVP'de **Chrome bütün olarak** whitelist'e girer (birinci yol).
Sekme başlığına göre ayrım (ikinci yol) YAPILMAYACAK — sadece başlık okuma
altyapısı hazır dursun (yukarıdaki gelecek sınırı #3).

---

## Platform soyutlaması

Önplandaki pencereyi ve idle süresini okuyan kod **tek bir arayüz arkasında**
olsun (ör. `platform_win.py` + soyut `platform_base.py`). Böylece ileride mac
istenirse tek yer değişir. Windows dışını şimdi implemente etme.

---

## Kod ve çalışma tarzı

- **Kod yazmadan önce mantığı kısaca açıkla**, sonra yaz. Kullanıcı önce mantığı görmek istiyor.
- Dürüst ol, gereksiz onaylama yapma. Bir karar riskliyse veya SPEC'te belirsizse **dur ve sor**, tahminle ilerleme.
- Kararları `SPEC.md`'deki inşa sırasına göre, adım adım ilerlet. Her adım çalışır durumda bitmeli.
- UI metinleri **Türkçe**. Kod (değişken, fonksiyon, dosya adları, yorumlar) **İngilizce**.
- Config ve veritabanı, kullanıcıya özel bir app-data dizininde tutulsun (ör. `QStandardPaths` / `%APPDATA%`), proje klasöründe değil.
- Tek-instance guard koy: uygulama iki kez açılmasın.

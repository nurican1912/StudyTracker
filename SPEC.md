# SPEC.md — StudyTracker Detaylı Spec

Bu dosya, uygulamanın tam gereksinimlerini ve inşa sırasını tanımlar.
`CLAUDE.md`'deki sabit kararlar ve guardrail'ler her zaman geçerlidir; bu dosya
onları detaylandırır. Çelişki olursa `CLAUDE.md` kazanır.

---

## 1. Amaç

Kişisel bir çalışma-takip masaüstü uygulaması. Kullanıcı ne kadar ve nerede
çalıştığını görmek, bir kronometreyle süre tutmak ve günün sonunda dürüst bir
özet almak istiyor. Hedef kitle: tek kullanıcı (uygulamanın sahibi), tek makine.

---

## 2. Modlar ve arka plan takibi

### 2.1 Düz kronometre
- Manuel başlat / durdur / sıfırla.
- Duvar saati sayar; hangi uygulamanın önplanda olduğuna bakmaz.
- Kitaptan çalışırken veya sadece süre tutmak için.

### 2.2 Odak-kilitli kronometre
- Sadece **whitelist**'teki bir uygulama önplandayken sayar.
- Whitelist dışı bir uygulamaya geçilince (ör. Steam) **otomatik duraklar**;
  geri dönülünce **otomatik devam eder**.
- Yanında whitelist seçici bulunur (bkz. §3.2).
- Bu modun gün bazında biriktirdiği "üretken saniye" değeri **temiz persist
  edilir** — bu, ileride gelecek kilidin okuyacağı sayıdır (`CLAUDE.md` gelecek sınırı #1).

### 2.3 Pasif takipçi (arka plan, her zaman açık)
- Engine çalıştığı sürece, seçili moddan **bağımsız**, "hangi uygulama kaç
  saniye önplandaydı" bilgisini sürekli sayar.
- Günlük log ve per-app kırılım **bundan** beslenir.
- Whitelist dışı uygulamalar da (Steam vb.) burada görünür — ama günlük
  **study toplamına** girmez (bkz. §5).

---

## 3. Bileşenler

### 3.1 Ana pencere
Üstte mod seçimi (düz / odak-kilitli), başlat–durdur–sıfırla düğmeleri.
Aynı pencerede: whitelist seçici, günlük log görünümü (§5), "bugün ne yaptım"
not alanı (§6), günlük hedef + ilerleme (§7), geçmiş/grafik görünümü (§8).
Düzeni sade ve okunur tut; tek pencerede sekmeli bir yapı uygundur.

### 3.2 Whitelist seçici
- O an çalışan / yakın zamanda önplana gelmiş uygulamaları listeler.
- Kullanıcı study-app olanları işaretler (VS Code, Chrome, Claude vb.).
- İşaretlenenler odak-kilitli kronometreyi ve "study toplamı"nı belirler.
- Process adı olarak saklanır; kullanıcıya dostane isimle gösterilir
  (ör. `Code.exe → VS Code`). Basit bir eşleme tablosu yeterli; bilinmeyenler
  ham exe adıyla gösterilebilir.

### 3.3 Mini widget
- Frameless, **always-on-top**, küçük, sürüklenebilir.
- Ana pencere minimize edilince / tray'e inince köşede belirir.
- Aktif olan neyse onu gösterir (kronometre değeri; mod bilgisi).
- Üstüne tıklayınca ana pencereyi geri getirir.
- Konumu hatırlanır (config).

### 3.4 System tray
- Pencereyi kapatmak (X) uygulamayı **kapatmaz**, tray'e indirir; engine döner.
- Tray menüsünde: Göster/Gizle, Çıkış.
- Gerçek çıkış sadece tray menüsündeki "Çıkış" ile olur.

### 3.5 Idle (boşta) tespiti
- Windows'ta son giriş zamanını oku (`GetLastInputInfo`).
- Klavye/fare **X dakika** (config'ten, varsayılan ör. 5 dk) hareketsizse:
  hem odak-kilitli kronometreyi hem pasif takipçiyi **duraklat**.
- Hareket geri gelince devam et.
- Amaç: "VS Code açık ama kullanıcı kahve molasında" durumunda log'un yalan
  söylememesi. Bu olmadan günlük veri güvenilmez.

---

## 4. Mimari

- **Engine / UI ayrımı** — `CLAUDE.md`'deki kural birebir geçerli. Engine
  pencereden bağımsız yaşar, app-level `QTimer` ile tick atar.
- **Tek doğruluk kaynağı:** engine. UI sadece okur.
- **Platform soyutlaması:** önplan penceresi + idle okuma tek arayüz arkasında
  (`platform_win.py` / soyut taban). Windows dışını implemente etme.
- **`enforcement/`** boş no-op modülü bırak (gelecek kilit için).
- **Tek-instance guard.**

Önerilen kabaca yapı (Claude Code detayı netleştirebilir):
```
studytracker/
  main.py                 # giriş noktası, tek-instance guard
  engine/
    engine.py             # tick, durum, tek doğruluk kaynağı
    tracker.py            # pasif takipçi
    stopwatch.py          # düz + odak-kilitli kronometre mantığı
    idle.py               # idle tespiti
  platform/
    base.py               # soyut arayüz
    win.py                # Windows implementasyonu (pywin32)
  data/
    db.py                 # SQLite şeması + erişim
    config.py             # JSON/QSettings config
  ui/
    main_window.py
    whitelist_view.py
    daily_log_view.py
    history_view.py       # grafikler (QtCharts)
    mini_widget.py
    tray.py
  enforcement/            # şimdilik boş / no-op (gelecek kilit)
```

---

## 5. Veri modeli (SQLite) ve günlük log

Tablolar (isimler örnek, Claude Code iyileştirebilir):
- `app_usage(date, app_name, seconds)` — pasif takipçi buraya upsert eder; per-app kırılım buradan.
- `sessions(id, date, mode, start_ts, end_ts, duration)` — kronometre oturumları.
- `daily_notes(date, text)` — kullanıcının doldurduğu "bugün ne yaptım".
- `daily_goal(date, target_seconds)` — günlük hedef (veya config'te tutulabilir).

**Günlük log görünümü** (kullanıcı bugüne girdiğinde görecekleri):
- Bugün toplam **study** süresi = **whitelist'teki** uygulamaların o günkü
  foreground toplamı.
- Per-app kırılım: "VS Code 3sa, Claude 1sa, Steam 40dk ..." — study-dışı
  uygulamalar da **görünür** ama study toplamına **girmez** (dürüst ama ayrıştırılmış).
- İstenirse study / study-dışı ayrımı görsel olarak belirtilir.

Config'te tutulacaklar (JSON/QSettings): whitelist, idle eşiği, mini widget
konumu, günlük hedef, dostane isim eşlemesi.

---

## 6. Notlar ("bugün ne yaptım")
- Serbest metin alanı, gün bazında kaydedilir (`daily_notes`).
- Kullanıcı elle doldurur. Otomatik bir şey yazma.

---

## 7. Günlük hedef + ilerleme
- Kullanıcı bir günlük hedef girer (ör. "4 saat").
- Bir ilerleme çubuğu, o günkü study toplamına göre dolar.
- Hedefe ulaşınca sessiz, minimal bir işaret (renk/etiket) — kutlama/animasyon YOK.
- Not: Bu çubuk, ileride gelecek kilidin "hedefe ulaşıldı mı" mantığının
  görsel temelidir.

---

## 8. Geçmiş / grafik görünümü
- Günlük log'u geçmişe yayan bir görünüm.
- **QtCharts** ile: günlük bazda bar chart (per-app veya toplam), haftalık
  trend için basit çizgi grafik.
- Veri zaten `app_usage`'da olduğu için ekstra veri kaynağı gerekmez.
- Aşırıya kaçma: birkaç sade, okunur grafik yeterli.

---

## 9. Manuel düzeltme
- Kullanıcı yanlış sayılmış süreyi **düzeltebilmeli**: bir kaydı sil, süreyi
  düzenle, veya elle süre ekle (ör. "kitaptan 1 saat çalıştım").
- Herhangi bir otomatik takipçi ara sıra yanılır; düzeltilemezse kullanıcı
  veriye güvenmeyi bırakır. Bu yüzden MVP'de var.

---

## 10. Paketleme ve dağıtım (GitHub'da paylaşılacak)

Bu proje GitHub'da açık paylaşılacak; Windows'u olan bir yabancı indirip
kurabilmeli. **İki kurulum yolu** da desteklenecek:

**(a) Hazır `.exe` — en kolay yol.**
- **PyInstaller** ile tek dosyalık `.exe`. Kullanıcı Python kurmadan çift
  tıklayıp çalıştırabilsin.
- `.exe` imzasız olduğu için Windows SmartScreen "tanınmayan uygulama" uyarısı
  gösterebilir. Bu normaldir; README'ye "böyle bir uyarı görürsen 'Ek bilgi →
  Yine de çalıştır' de" notu koy.
- Yayın, GitHub Releases üzerinden düşünülür (build çıktısı repoya commit'lenmez).

**(b) Kaynaktan kurulum — Python bilenler için.**
- `requirements.txt` üret (PySide6, psutil, pywin32; sürümleri sabitle).
- README'de net adımlar: repoyu indir → `pip install -r requirements.txt` →
  `python main.py`. Bir yabancının takip edebileceği kadar açık olsun.

**Temiz ilk açılış (kritik):**
- Paket, geliştiricinin verisini İÇERMEZ. Veritabanı ve config kullanıcıya
  özel dizinde (`%APPDATA%` / `QStandardPaths`) oluşturulur; ilk açılışta
  boş/temiz başlar. `.gitignore` ile yerel veri, build çıktıları ve
  `__pycache__` repoya girmesin.

**README.md (herkese açık projenin kapısı):**
- Ne olduğu (kısa tanıtım) + bir ekran görüntüsü için yer.
- Özellikler listesi.
- İki kurulum yolu (yukarıdaki a ve b), adım adım.
- SmartScreen uyarısı notu.
- Hangi platform (Windows) ve gereksinimler.
- Türkçe yazılabilir (kullanıcı kitlesi Türkçe); istenirse kısa İngilizce özet.

**LICENSE:**
- **MIT lisansı** dosyası ekle. Telif satırına projenin sahibinin adını ve
  yılı yaz (kullanıcı doğrulayacak). Ticari amaç yok; MIT en cömert ve basit seçenek.

**Opsiyonel:** Windows açılışında otomatik başlatma bir ayar olarak sunulabilir
(basitse ekle, zorlaşırsa "sonra" diye bırak ve sor). Katkı altyapısı
(CONTRIBUTING vb.) EKLENMEYECEK — kapsam dışı.

---

## 11. Önerilen inşa sırası

Her adım çalışır durumda bitmeli. Bir sonrakine geçmeden önce test et.

1. **Çekirdek:** proje iskeleti, tek-instance guard, SQLite şeması, config, platform arayüzü (Windows: önplan penceresi + idle okuma) + **pasif takipçi**. Her şey bunu okuyor; önce bu.
2. **Ana pencere + düz kronometre** (başlat/durdur/sıfırla).
3. **Odak-kilitli mod + whitelist seçici** (üretken saniyeyi gün bazında persist et).
4. **Idle tespiti** (kronometre + takipçiyi duraklat).
5. **Günlük log + notlar + günlük hedef/ilerleme.**
6. **Geçmiş/grafik görünümü (QtCharts).**
7. **Mini widget + system tray.** (En sona: diğerleri çalışmadan gösterecek şey yok.)
8. **Dağıtım paketi:** PyInstaller `.exe` + `requirements.txt` (kaynaktan kurulum) + `.gitignore` + README + MIT LICENSE. (bkz. §10)

Kilit/enforcement bu sıraya **girmez**; sadece `enforcement/` boş sınırı ve
üretken-saniye persist'i hazır bırakılır.

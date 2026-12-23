# StudyTracker 2.0: Tasarım Belgesi

Tarih: 2026-12-16 · Durum: onaylı. Ana ekran düzeni ve renk güncellemesi
(§4.5, §5, §6.1, §6.2) 2026-12-17'de onaylandı.
Onaylı görseller (tarayıcıda açılır):
- **Güncel ana ekran ve renkler (2026-12-17):** düzen C, Odak kartı, turkuaz,
  açık + koyu tema, üç pencere boyutu:
  [`assets/2026-12-17-home-layout-c-mockup.html`](assets/2026-12-17-home-layout-c-mockup.html)
- İlk mockup (2026-12-16): Odaklar sayfası ve mini pencere için hâlâ geçerli.
  Oradaki tek kolonlu Sayaç ekranı, açılır odak seçicisi ve teal renkler
  yukarıdaki güncel görselle değişti:
  [`assets/2026-12-16-home-mockup.html`](assets/2026-12-16-home-mockup.html)

> "**Benim kararım**" diye işaretlenen maddeler kullanıcıyla konuşulmadı;
> makul varsayılan olarak seçildi, kullanıcı itiraz edebilir.

---

## 1. Ne ve neden

StudyTracker bugün Windows'a özel, Python + PySide6 ile yazılmış kişisel bir
çalışma takip uygulaması (v1). Kullanıcı onu üç şey için yeniden yazdırıyor:

1. **Üç işletim sistemi:** Windows, Linux ve macOS'ta tek kod tabanıyla çalışsın.
2. **Modern arayüz:** Mevcut arayüz "2000'lerden kalma" duruyor. Yeni arayüz
   sade, olgun ve profesyonel olmalı. İlk denemeler "çocuksu" bulunup
   reddedildi; onaylanan yön nötr yüzeyler, ince çizgiler, tek vurgu rengi.
3. **Profesyonel açık kaynak proje:** Kullanıcının her gün kendisinin
   kullanacağı, başkalarının da indirip kurabileceği, katkı (en azından yeni
   dil) alabilecek bir proje.

Vizyon: **"ActivityWatch'ın yaptığı her şeyi yapan, üstüne bizim ince
dokunuşlarımızı ekleyen bir uygulama."** Ana ekran sade kalır. Ayrıntı
isteyen kişi ayrı ekranlarda (Aktivite, Zaman Çizelgesi) ActivityWatch
seviyesinde görsellik bulur. Bizi ayıran dokunuşlar: odak presetleri ve
hedefli halka (v2.0), ardından "hedef dolana kadar uygulama kilidi" (v2.1).
Bu kilit masaüstünde başka hiçbir uygulamada yok.

Kullanıcı Rust bilmiyor ve kodu tamamen Claude'a bırakıyor. Daha sonra Tauri
öğrenip birlikte kod incelemesi yapacak. Bu, mimarinin basitleştirileceği
anlamına **gelmiyor** (kullanıcı açıkça "projeyi olması gerektiği gibi
yapalım" dedi). Sadece kodun okunabilir ve incelenebilir olması gerekiyor.

### Yol haritası (kullanıcı onayladı)

| Sürüm | İçerik |
|---|---|
| v1.0.0 | Mevcut Python sürümü etiketlenir, `.exe` ile GitHub Release yapılır (kullanıcı exe'yi test edince). |
| **v2.0** | **Bu belgenin kapsamı.** Tauri ile yeniden yazım: v1 özellikleriyle eşdeğerlik + yeni arayüz + ActivityWatch seviyesinde ayrıntı ekranları + TR/EN + v1 verisinin içe aktarımı. |
| v2.1 | Kilit: hedef dolana kadar seçili masaüstü uygulamaları/kategorileri açılamaz. Sadece masaüstü uygulamaları. |
| v2.2 | Chrome eklentisi: site bazında takip, ardından site kilidi. |

v2.0'da v2.1 ve v2.2 inşa **edilmez**; sadece yolları açık bırakılır (§11).

---

## 2. Hedefler, hedef olmayanlar, anti-hedefler

### Hedefler (v2.0)
- Windows, Linux ve macOS'ta kurulup çalışan, günlük kullanılabilir uygulama.
- v1'in her özelliğinin karşılığı (eşdeğerlik listesi §10).
- Onaylı mockup'lardaki ana ekran ve akış (§5, §6).
- ActivityWatch seviyesinde ayrıntı: Aktivite özeti, Zaman Çizelgesi,
  hiyerarşik kategoriler + kural düzenleyici, gün/7/30 gün, tarih gezintisi,
  filtreler, dışa aktarma (§7).
- Türkçe ve İngilizce arayüz; başkaları yeni dil dosyası ekleyebilir.
- v1 verisinin ilk açılışta otomatik içe aktarılması (kopyalanır, v1 dosyalarına dokunulmaz).
- GitHub Actions ile üç sistemde test + kurulum paketi (msi/nsis, dmg, AppImage/deb).

### Hedef olmayanlar (v2.0'da yok)
- Kilit / engelleme (v2.1). Chrome eklentisi ve site takibi (v2.2).
- Mobil uygulama.
- **Kalıcı yasaklar** (CLAUDE.md guardrail'leri, sürümden bağımsız):
  hesap, bulut, senkron, çoklu cihaz; Pomodoro; gamification (seri, rozet,
  puan, kutlama); bildirim spam'i; telemetri.
- Kod imzalama (Apple Developer hesabı vb.) şimdilik yok, ileride.
- Sistem geneli (global) kısayollar. **Benim kararım:** Wayland'da çalışmıyor,
  sistemler arası çakışma riski var.
- Günün başlangıç saatini ayarlama (ör. "gün 04:00'te başlar"). Gün yerel gece yarısında döner.

### Anti-hedefler (teknik olarak çalışsa bile başarısızlık sayılır)
- Pencere gizlenince, küçültülünce ya da tray'e inince sayacın durması.
- Veri kaybı: kaydedilmemiş not, çökme ya da çıkışta kaybolan süre.
- Yalan söyleyen veri: boştayken, uykudayken ya da ekran kilitliyken sayılan
  süre. Tek istisna Serbest: elle kontrol edilen bir kronometre olduğu için
  boşta ve ekran kilidinde saymaya devam eder (§6.3).
- Aynı sayının farklı ekranlarda farklı görünmesi (tek doğruluk kaynağı bozulmuş demektir).
- Kullanıcıyı azarlayan, suçlu hissettiren, bildirimle rahatsız eden ton.
- Çocuksu ya da eski görünen arayüz.
- Kullanıcının haberi olmadan dışarıya veri gönderen uygulama.

---

## 3. Kısıtlar

- **Test:** Kullanıcı sadece Windows'ta elle test edebiliyor. Linux için Hyper-V
  Ubuntu sanal makinesi kullanılabilir (Win10 Pro). macOS sadece CI'da test
  edilir ve "beta" etiketiyle yayınlanır.
- **Wayland:** Önplandaki pencere çoğu Wayland masaüstünde okunamayabilir.
  Uygulama çökmeden, açık bir mesajla zarifçe geri çekilmeli (§8.3).
- **macOS:** Pencere başlığı okumak sistem izni gerektirir. İzin yoksa
  uygulama adı ile çalışmaya devam eder ve izni nasıl vereceğini anlatır.
- **İmzasız paketler:** README'de Windows SmartScreen ("Ek bilgi → Yine de
  çalıştır") ve macOS ("Sistem Ayarları → Gizlilik ve Güvenlik → Yine de Aç")
  adımları anlatılır.
- **Çevrimdışı:** Yazı tipleri ve ikonlar uygulamayla birlikte gelir, CDN yok.
- **Ağ:** Tek ağ isteği güncelleme denetimidir (GitHub Releases). Ayarlardan
  kapatılabilir. Güncelleme kullanıcının onayı olmadan kurulmaz.
  **Benim kararım:** varsayılan açık.
- **Bağımlılıklar:** Yeni kütüphaneler plan aşamasında liste halinde
  kullanıcıya sunulur ve onay alınır (CLAUDE.md kuralı).
- **Dil:** Arayüz metinleri TR + EN. Kod, yorumlar ve dosya adları İngilizce.
- **Skill kısıtı:** UI UX Pro Max eklentisindeki `design` (logo/ikon), `brand`,
  `banner-design` ve `slides` skilleri kullanılmaz. `design` dış yapay zekâ
  servislerine istek gönderiyor.

---

## 4. Yaklaşımlar (kullanıcıyla konuşuldu, seçildi)

### 4.1 Teknoloji yığını
| Seçenek | Artı | Eksi |
|---|---|---|
| Python + PySide6'yı çok platforma taşımak | Mevcut kod korunur | ~55 MB paketler; paketleme ve güncelleme her sistem için ayrı ayrı uğraş; modern web tabanlı UI ekosisteminden uzak |
| Electron + TypeScript | Web UI, geniş ekosistem | 100 MB+ kurulum, yüksek RAM; işletim sistemi API'leri için yine native modül gerekir |
| **Tauri 2 (Rust çekirdek + React/TS arayüz)** | Küçük kurulum; tray, otomatik başlatma, tek örnek ve güncelleyici hazır eklenti; derleme zamanı güvenliği; ActivityWatch da aynı yöne geçiyor (aw-tauri) | Rust öğrenme eğrisi (kodu Claude yazıyor, kullanıcı sonra inceleyecek) |

**Seçilen: Tauri 2.** Gerekçe: küçük ve hızlı kurulum paketleri, hazır
paketleme ve güncelleme altyapısı, kendi yazıp test edemeyeceğimiz
sisteme özel kod miktarının az olması.

### 4.2 Motor (engine) nerede yaşar
- **Rust tarafında (seçilen).** Gizli ya da küçültülmüş webview'ler
  zamanlayıcıları yavaşlatır. İşletim sistemi API'leri ve SQLite zaten Rust
  tarafında. Arayüz sadece olayları dinler ve komut gönderir.
- Webview'de JavaScript (reddedildi): pencere gizlenince sayaç kayar ya da durur.
  Bu doğrudan bir anti-hedef.

### 4.3 Sayaç akışı
- (a) Odak kendi sayfasında çalışır, ana ekran sadece düz kronometre (reddedildi).
  İki sayaç aynı anda görünür hale gelir ve "sayaç durdu mu, hangisi neyi
  sayıyor?" karışıklığı doğar.
- **(b) Tek sahne, ayrı kütüphane (seçilen).** Çalışan sayaç her zaman Sayaç
  ekranındadır. Ne sayılacağı Sayaç ekranındaki **Odak kartından** seçilir;
  halkanın üstündeki etiket ne sayıldığını gösterir. Odaklar sayfası
  kütüphanedir (düzenle, sil). Aynı anda tek sayaç çalışır.

### 4.4 Kategoriler ne zaman uygulanır
**Benim kararım:** kategoriler kayıt anında değil, **sorgu anında**
uygulanır (ActivityWatch da böyle yapıyor). Kural değişince geçmiş veri de
yeni kurala göre görünür. Kayıtlı odak toplamları (§6.4) bundan etkilenmez;
onlar sayıldıkları andaki kurala göre kesinleşir.

### 4.5 Ana ekran düzeni (2026-12-17, kullanıcı kararı)
İlk sürüm tek kolondu ve tam ekranda sayfanın yarısı boş kalıyordu.
Kullanıcının isteği: ekran küçük pencerede de tam ekranda da aynı görünsün.
- (a) Dikey: halka üstte, kartlar altta 2×2 (reddedildi). Uzun ve dar bir
  düzen; geniş pencerede iki yan, büyütsek bile boş kalır.
- (b) İki kolon: halka solda, kartlar sağda alt alta (değerlendirildi).
  İki boyutta da aynı görünüyor ve sade, ama kullanıcı (c)'yi daha çok beğendi.
- **(c) Halkanın etrafı ızgara (seçilen).** Solda Bugün ve Odak, ortada
  halka, sağda Bu hafta ve En çok kullanılan, altta Not. Tam ekranda en dolu
  ve dengeli görünen düzen. İlk denemede yan kolonlar sabit genişlikteydi;
  pencere daralınca sıkışma halkaya düşüyordu. Bu yüzden yan kolonlar
  pencereyle daralır, yer önce halkaya kalır (§6.2).
- Kullanıcının taslağındaki "Seri" (streak) kartı alınmadı: kalıcı yasak (§3).
  "Hedef" kartı Odak kartına katıldı, çünkü hedef bir odağa aittir.

---

## 5. Görsel dil (onaylandı)

- **Vurgu rengi turkuaz (2026-12-17, kullanıcı kararı; önceki "Sakin Teal"in
  yerine).** Nötr yüzeyler, turkuaz sadece vurgu rengi. Tema başına ton
  değişir: #22D3EE açık zeminde hem okunmuyor (beyazla 1,8:1) hem de sakin
  bir araç için fazla parlak. Bu yüzden açık temada koyu turkuaz, koyu temada
  parlak turkuaz kullanılır.
- **Açık tema:**
  `bg #FAFAFA · card #FFFFFF · fg #18181B · muted-fg #71717A · border #E4E4E7 · soft #EDEDF0 · accent #0E7490 · on-accent #FFFFFF`
  (accent beyazla 5,4:1; vurgu rengindeki yazılar da okunur.)
- **Koyu tema "Kömür"** (Orca editörünün koyu teması gibi):
  `bg #1E1E1E · side #181818 · card #252526 · fg #E6E6E6 · muted-fg #9D9D9D · border #333335 · soft #2D2D30 · accent #22D3EE · on-accent #083344`
  (#083344 ikon #22D3EE üstünde 7,4:1.)
- Halka geçişi: açık `#22D3EE → #0E7490`, koyu `#0E7490 → #67E8F9`. Uca doğru belirginleşir.
- Seçili satır zemini: accent'in ~%10'u.
- Haftalık grafik: bugün accent, geçmiş günler ikincil yazı renginde
  (muted-fg). **Benim kararım:** taslaktaki açık turkuaz çubuklar zemine
  karşı 3:1'in altında kalıyordu; gri her iki temada 4,8:1 ve üstü.
- **Tehlike rengi (2026-12-21):** Silme gibi geri alınamaz işlemler için
  `--st-danger` (açık `#B91C1C`, koyu `#F87171`) ve üstündeki yazı için
  `--st-on-danger` (açık `#FFFFFF`, koyu `#1E1E1E`). `src/styles/app.css`
  içinde tanımlı. Renk tek başına anlam taşımaz; düğmede yazı da vardır.
- Tema: Açık / Koyu / Sistem. **Benim kararım:** varsayılan Sistem.
- Yazı tipi **Inter** (uygulamayla birlikte gelir). Sayaç rakamları ince
  (300), `tabular-nums`, böylece rakamlar değişirken genişlik oynamaz.
- Küçük köşe yarıçapları (6–8 px; sayaç düğmeleri 12–14 px), ince
  kenarlıklar, gölge yok. İstisna: açılır menüler ve mini pencere hafif
  gölgeyle yüzeyden ayrılır.
- İkonlar SVG, Lucide ailesi. Emoji yok.
- **Logo (kullanıcı çizdi, 2026-12-21 onaylı):** açık halka + akrep ve yelkovan
  + sağ üstte nokta. Uygulama simgesi koyu zeminli (#0F172A, işaret #22D3EE);
  zeminsiz turkuaz açık görev çubuğunda okunmuyor (1,6:1). 24 px ve altındaki
  simgelerde ve tray simgesinde nokta yok, o boyutta halkaya karışıyor.
  Uygulama içinde (kenar çubuğu) zeminsiz ve accent renginde.
  Kaynak: `src-tauri/icons/app-icon.svg` ve `app-icon-small.svg`.
- Masaüstü bağlamı: fare + klavye. UI UX Pro Max'in mobil kuralları (44 px
  dokunma, mobile-first) birebir uygulanmaz. Ama her etkileşimli öğe
  klavyeyle erişilebilir olur ve görünür odak halkası taşır.
- Hareket: kısa, anlamlı geçişler. `prefers-reduced-motion` açıksa animasyonlar anında olur.
- UI UX Pro Max tasarım sistemi bu yön kesinleşince proje köküne yazılır
  (`design-system/`, `--persist`). Not olarak masaüstü/fare-klavye bağlamı ve
  yerel yazı tipi eklenir.

---

## 6. Ana akış: Sayaç ve Odaklar (onaylandı)

### 6.1 Uygulama kabuğu
- **Sol kenar çubuğu** (üst bar değil), daraltılabilir: açık ~176 px,
  daraltılmış ~52 px (sadece ikonlar). Durumu hatırlanır.
  Öğeler: **Sayaç** (ana ekran), **Odaklar**, **Aktivite**, **Zaman
  Çizelgesi**, **Kategoriler** ve altta **Ayarlar**.
- Başka bir sayfadayken bir sayaç çalışıyorsa kenar çubuğunda "Sayaç"ın
  yanında canlı süre görünür. Daraltılmış halde ikonun üstünde küçük bir nokta çıkar.
- Pencere başlık çubuğunun sağında mini pencereyi açan bir ikon bulunur.
  **Benim kararım:** Windows ve Linux'ta özel başlık çubuğu; macOS'ta yerel
  trafik ışıkları korunur (overlay başlık stili).
- **Benim kararım:** dar pencerede (860 px ve altı) kenar çubuğu kendiliğinden
  daralır ve orada açılamaz; genişletme düğmesi gizlenir. Açılsaydı yer
  halkadan alınır, düğmeler kartların üstüne binerdi.
  Minimum pencere boyutu, ana ekranın tamamı sığacak şekilde belirlenir.
- **Her boyutta aynı görüntü (kullanıcı isteği, 2026-12-17).** Düzen her
  boyutta aynı kalır; dar pencerede tek kolona dönmez.
  - Büyük pencerede arayüzün tamamı orantılı büyür. Oran,
    `yükseklik / 760` ile `genişlik / 960` değerlerinin küçüğüdür, en az 1.
    1080p tam ekranda bu yaklaşık 1,4 kattır. Üst sınırı builder seçer.
  - Oran 1'de kalan pencerelerde yer, yan kolonların daralmasıyla açılır (§6.2).
- **Benim kararım, açılış boyutu:** Pencere ekranın çalışma alanının
  yaklaşık dörtte üçü büyüklüğünde, ortada açılır. Böylece ilk açılışta da
  tam ekrandaki oran görülür. Sabit 960×760 değil; 760 px yükseklik %150
  ölçekli 1080p dizüstü ekranların çalışma alanına (~672 px) sığmıyor.
- **Benim kararım, en küçük pencere:** 720×600. Bu boyutta da ana ekran
  kaydırmadan sığar.

### 6.2 Sayaç ekranı
Düzen C (§4.5; görsel: `assets/2026-12-17-home-layout-c-mockup.html`).
Üç kolon ve bir alt satır:
- **Sol kolon** (iki satır boyunca): "Bugün" kartı, altında Odak kartı
  (kalan yüksekliği doldurur).
- **Orta kolon:** etiket → halka → durum satırı → düğmeler, dikeyde ortalı.
- **Sağ kolon:** "Bu hafta" kartı (kalan yüksekliği doldurur), altında
  "En çok kullanılan".
- **Alt satır** (orta + sağ kolon boyunca): Not kartı.

```
┌ Bugün ────────┐                                    ┌ Bu hafta   12sa 28dk ┐
│ Çalışma   2sa │      [ ◎ Ders · hedef 4sa ]        │      █               │
│ Ç. dışı  35dk │                 |                  │   █  █     █         │
│ Boşta    12dk │            (  halka  )             │   █  █  █  █         │
├ Odak  Yönet → ┤              3:12:05               │  Pt Sa Ça Pe Cu Ct Pz│
│ ⏱ Serbest     │       ● Sayıyor · VS Code          ├ En çok kull.  Tümü → ┤
│ ◎ Çalışma 1sa │           [■]   [ ⏸ ]              │ VS Code     1sa 52dk │
│ ◎ Ders    3sa │                                    └──────────────────────┘
│ [+ Yeni odak] │  ┌ Not ───────────────────────────────────────────────────┐
└───────────────┘  │ Bugün ne yaptın? Kısa bir not ekle…                    │
                   └────────────────────────────────────────────────────────┘
```

**Kolon genişlikleri:** Sol kolon içerik genişliğinin %22'si (en az 200,
en çok 250 px), sağ kolon %23'ü (en az 190, en çok 270 px); ortası kalanı
alır. Halka çapı orta kolona ve yüksekliğe sığan en büyük değerdir, en çok
320 px. Değerler büyütme öncesi (oran 1) içindir (§6.1). Dar kolonda uzun
adlar üç noktayla kısalır, kart başlıkları alt satıra kaymaz.

**Etiket:** Halkanın üstünde, ne sayıldığını gösteren tıklanmayan etiket:
"⏱ Serbest" ya da "◎ Ders · hedef 4sa". Odak burada değil, Odak kartında
seçilir; aynı işi yapan iki yer olmasın diye eski açılır seçici kaldırıldı.

**Halka:** Kalın (~16 px), geçişli renk, uçları yuvarlak. Ucunda nokta **yok**.
Halkanın üstünde ya da içinde sayaç rakamları dışında **hiç yazı yok**.
| Durum | Ortadaki süre | Halkanın dolumu | Tepedeki `\|` |
|---|---|---|---|
| Serbest | Bu oturumun süresi | Saatte bir tur | Yok |
| Odak, hedefli | Odağın **bugünkü toplamı** | Hedefe doğru; bir tur = hedef | Var (dışarıda, 12 yönünde) |
| Odak, hedefsiz | Odağın bugünkü toplamı | Saatte bir tur | Yok |

- Tur tamamlanınca (hedefsizde her saat) halka kısa bir animasyonla başa
  döner ve dolmaya devam eder. Azaltılmış hareket açıksa anında döner.
- Hedef dolunca halka dolu kalır, sayaç saymaya devam eder. Kutlama yok.
- Hedefli odakta fare halkanın üstüne gelince küçük bir ipucu kutusu çıkar:
  "Hedef 4sa · %80 · 48dk kaldı". Normalde halkada yazı yoktur.
- Erişilebilirlik: halka `role="img"`; görünmeyen metin karşılığı taşır
  (ör. "Ders bugün 3 saat 12 dakika, hedef 4 saat, yüzde 80"). Böylece
  görsel olarak yazısız kalır ama ekran okuyucu bilgiyi alır.

**Durum satırı** (halkanın altında, halkanın parçası değil). Metinler örnektir:
- Serbest çalışıyor: "Sayıyor · 13:12'den beri"
- Odak sayıyor: "Sayıyor · VS Code"
- Odak bekliyor: "Bekliyor · Steam bu odakta sayılmıyor"
- Boşta: "Boştasın · sayaç bekliyor"
- Duraklatıldı: "Duraklatıldı"

**Düğmeler:** Köşeleri yuvarlatılmış kare, sadece ikon. Fare üzerine gelince
ya da klavyeyle odaklanınca ad ve kısayol görünür. Her düğme `aria-label` taşır.
İkisi aynı boyuttadır (52 px, kullanıcı isteği 2026-12-21); birincil düğme rengiyle ayrılır.
| Mod | Sol (ikincil) | Sağ (birincil) |
|---|---|---|
| Serbest | ↺ Sıfırla (R) | ▶/⏸ Başlat/Duraklat (Boşluk) |
| Odak | ■ Odağı bitir | ▶/⏸ Başlat/Duraklat (Boşluk) |

**"Bugün" kartı:** Çalışma / Çalışma dışı / Boşta süreleri. Pasif
takipçiden gelir, sayaçtan bağımsızdır. "Çalışma", Çalışma kategorisi
(ve alt kategorileri) demektir. Kategoriler gelene kadar kart "Aktif /
Boşta" gösterir.

**Odak kartı:** Ne sayılacağı burada seçilir.
- Başlıkta "Odak" ve Odaklar sayfasına giden "Yönet →".
- Satırlar: önce Serbest, sonra her odak. Odak satırında sağda bugünkü
  toplam; hedefi varsa altında ince ilerleme çubuğu. Seçili satır vurgulu
  ve `aria-pressed` taşır.
- Satıra tıklamak o sayaca geçer (§6.3 "Seçimle geçiş"). Halka, süre, etiket
  ve durum satırı hemen o sayaca göre değişir.
- Satırlar sığmazsa liste kart içinde kayar.
- Klavye: satırlar düğmedir, Tab ile gelinir; ↑↓ satırlar arasında gezer,
  Enter/Boşluk seçer.
- Sonda kesik çizgili **"+ Yeni odak"**: ana ekranın üstünde odak
  düzenleyiciyi açar (§6.5). "Kaydet" yeni odağı oluşturur ve hemen seçer.

**"Bu hafta" kartı:** Bu haftanın günlük Çalışma süreleri, çubuk grafik.
- Pazartesi'den Pazar'a 7 çubuk. Bugün vurgu renginde ve gün adı koyu
  yazılır (renk tek başına taşımasın diye); geçmiş günler gri, gelecek günler boş.
- Başlıkta haftanın toplamı. Bugünün çubuğu "Bugün" kartındaki Çalışma
  süresine eşittir; kategoriler gelene kadar ikisi de aktif süredir.
- Çubuğun üzerine gelince gün ve süre görünür. Ekran okuyucu için grafik
  metin karşılığı taşır (her gün ve süresi).
- Pasif takipten gelir, sayaçtan bağımsızdır; Bugün kartıyla aynı sıklıkta
  yenilenir.

**"En çok kullanılan" kartı:** Bugünün ilk 3 uygulaması, gerçek ikon ve
dostane adla. Başlıkta Aktivite'ye giden "Tümü →" bağlantısı bulunur
(Aktivite ekranı gelince).

**Not kartı:** "Bugün ne yaptın? Kısa bir not ekle…". Kartın içi çok
satırlı yazı alanıdır; uzun not kart içinde kayar. **Otomatik kaydedilir:**
yazarken kısa bir gecikmeyle, odaktan çıkınca ve uygulama kapanırken.
Kaydet düğmesi yok. v1'deki "kaydetmeden çıkınca not kaybolur" hatası
böylece tasarım gereği kapanır.

### 6.3 Sayaç davranışı (engine kuralları)
- **Aynı anda tek sayaç çalışır.** Başka bir sayaç seçilince öncekinin
  oturumu kaydedilir ve kapanır.
- **Serbest:** Duvar saatini sayar, hangi uygulamanın önde olduğuna bakmaz.
  **Boşta olmak Serbest'i durdurmaz.** Kitaptan çalışırken klavyeye
  dokunulmaz; v1'de de böyleydi.
- **Boşta süresi geriye dönük silinir (kullanıcı kararı):**
  - Boşta eşiği dolunca son klavye/fare hareketinden bu yana geçen süre
    pasif takipten ve odak toplamından geri silinir.
  - Örnek, eşik 5 dk: 14:00'te kalkan kullanıcı için 14:05'te
    "14:00'ten beri boşta" kaydedilir; 14:00–14:05 hiçbir yerde çalışma sayılmaz.
  - Silme anında halka ve sayaç geri gider (kullanıcı o an masada değildir).
  - Serbest etkilenmez.
  - Eşik Ayarlar › Takip'ten değiştirilebilir (§7.5). Engine son eşik
    kadar süreyi geri alınabilir tutmalı; yöntemi builder seçer.
- **Ekran kilidi (kullanıcı kararı):**
  - Odak ve pasif takip, ekran kilitlenince boşta eşiğini beklemeden hemen durur.
  - **Serbest saymaya devam eder.** Kitap okurken ekran kendiliğinden
    kilitlenebilir. Masadan kalkarken kullanıcı Serbest'i elle duraklatır.
  - Ekran kilidi üç sistemde de algılanmalı (builder yöntemini seçer).
- **Odak:** Sadece sayaç çalışıyorken, önde odağın saydığı bir uygulama
  varken ve kullanıcı boşta değilken sayar.
  - Seçtiğin uygulamalar **"Sayılır"**: önplandaki uygulama listedeki bir
    uygulamaysa ya da listedeki bir kategoriye (alt kategoriler dahil) giriyorsa sayar.
  - Seçtiğin uygulamalar **"Sayılmaz"**: önplandaki uygulama listede değilse
    sayar. v2.0'da bu sadece "önde iken sayaç bekler" demektir. v2.1'de aynı
    liste gerçek kilide dönüşür.
  - **Benim kararım:** StudyTracker'ın kendi pencereleri nötr sayılır. Saate
    bakmak için uygulamaya geçmek odağı durdurmaz.
- **Sıfırla (sadece Serbest):** Oturumu kaydedip kapatır ve sayacı sıfırlar.
  Süre kaybolmaz. v1'de de böyleydi: "durdur" kaydeder, "sıfırla" sadece ekranı sıfırlar.
- **Çalışan odak silinirse (2026-12-21):** Oturum kaydedilir ve duraklatılmış,
  sıfırdaki Serbest'e dönülür.
- **Önde uygulama yoksa:** Önde hiçbir uygulama yoksa odak sayamaz, bekler.
- **Odakta sıfırlama yok.** Yanlış sayılan süre Aktivite'deki manuel düzeltmeyle düzeltilir (§7.1).
- **Odağı bitir (■):** Odak oturumunu kaydeder ve duraklatılmış, sıfırdaki Serbest'e döner.
- **Odak toplamı gün boyu birikir.** Durdurup başlatınca kaldığı yerden
  devam eder. Yerel gece yarısında yeni gün başlar. Gece yarısını geçen
  oturum muhasebede iki güne bölünür.
- **Seçimle geçiş (benim kararım):** Odak kartında başka bir satır seçilince: önceki sayaç çalışıyorsa yenisi
  çalışarak başlar, duraklatılmışsa yenisi de duraklatılmış bekler.
  Odaklar sayfasındaki "Başlat" her zaman çalıştırarak başlatır ve Sayaç ekranına götürür.
- **Açılış (benim kararım):** Uygulama her açılışta duraklatılmış, sıfırdaki
  Serbest ile başlar. Çıkışta çalışan oturum kaydedilip kapatılır; v1'de de böyleydi.
- **Uyku / hazırda bekleme (benim kararım):** Bilgisayar uykudayken geçen
  süre hiçbir sayaca ve pasif takibe eklenmez. Sayacın çalışıyor/duraklatılmış
  durumu korunur, sadece aradaki boşluk atlanır.
- **Zaman ölçümü:** Saniye sayarak (tick saymak) değil, gerçek zaman farkıyla
  ölçülür. Uyku boşlukları tespit edilir. Engine kesintiye uğrasa bile sayılar kaymaz.
- **Klavye kısayolları:** Boşluk başlatır/duraklatır, R sıfırlar (Serbest).
  Yazı alanındayken kısayollar devre dışıdır.

### 6.4 Odak modeli
Bir **odak** şunlardan oluşur:
- ad,
- mod: seçilenler sayılır / sayılmaz (kodda `allow` / `deny`),
- öğeler: uygulamalar ve/veya kategoriler,
- isteğe bağlı günlük hedef (saat:dakika).

Her odağın **günlük sayılan saniyesi** temiz biçimde saklanır. Bu, v1'in
"üretken saniye"sinin halefidir ve v2.1 kilidinin okuyacağı sayıdır.

- İlk açılışta hazır bir **"Çalışma"** odağı vardır: seçilenler sayılır,
  öğesi Çalışma kategorisi, hedefi yok. v1'den gelen kullanıcıda hedefi
  v1'deki `default_goal_seconds` olur (§9).
- Odak kartı her zaman görünür. Sadece Serbest ve Çalışma olsa da kart
  yerinde durur. Böylece ana ekranın düzeni sabit kalır.
- **Benim kararım:** Silinen odağın geçmişi kaybolmaz. Oturumlar adın o anki
  kopyasını taşır; odak "silinmiş" olarak işaretlenir.

### 6.5 Odaklar sayfası (kütüphane)
- Kartlar ızgarası. Her kartta ad, uygulama ve kategori ikonları (kural
  cümlesi yazılmaz; "Sayılmaz" odağında ikonların önünde soluk "Hariç" yazar), bugünkü
  toplam, hedef varsa ince ilerleme çubuğu bulunur. İşlemler: **Başlat**
  ve ⋯ menüsü (Düzenle, Sil).
- Çalışan odağın kartı vurgulanır; üzerinde "● Çalışıyor" rozeti ve
  "Başlat" yerine **"Sayaca git"** bulunur.
- Sonda kesik çizgili **"Yeni odak"** kartı: "Uygulamaları seç, istersen
  günlük hedef koy".
- **Kullanıcı kararı (2026-12-22):** Kural cümleleri ("Sadece bunlar sayılır" /
  "Bunlar hariç her şey sayılır") profesyonel görünmediği için kaldırıldı.
  Düzenleyicide "Seçtiğin uygulamalar: Sayılır / Sayılmaz" anahtarı ve altında
  tek satır açıklama var.
- **Odak düzenleyici (2026-12-21, çizildi ve kullanıcı onayladı).** Mockup:
  `docs/superpowers/specs/assets/2026-12-21-focuses-mockup.html`. 640 px
  genişliğinde iki sütunlu iletişim penceresi.
  - Sol: Ad; "Seçtiğin uygulamalar: Sayılır | Sayılmaz" ve altında tek satır
    açıklama; isteğe bağlı günlük hedef (sa/dk).
  - Sağ: "Uygulamalar | Kategoriler" anahtarı (seçili sayılarıyla), arama,
    onay kutulu liste.
  - Kaydet düğmesi hep açıktır; sorun varsa ilkini gösterir. Silme onay ister.
  - Ana ekranın üstünde açılır: Odak kartındaki "+ Yeni odak"tan (kaydedilen
    odak hemen seçilir) ve Odaklar sayfasından.

### 6.6 Mini pencere (mini widget)
Onaylı görünüm:
- ~176 px genişlikte kart; sağ üstte ×.
- İnce rakamlarla süre.
- Durum satırı, ör. "Ders · Sayıyor · VS Code".
- Hedef varsa ince ilerleme çubuğu.

Davranış:
- Çerçevesiz, her zaman üstte, sürüklenebilir; konumu hatırlanır ve görünür
  ekran alanına sığdırılır.
- Tıklayınca ana pencere gelir.
- **Kolay aç/kapat:** kendi × düğmesi, başlık çubuğundaki ikon, tray menüsü
  ve uygulama içi kısayol (**benim önerim:** Ctrl/Cmd+Shift+M).
- Ayarlar seçenekleri: "Pencere gizlenince göster" / "Her zaman göster" /
  "Hiç gösterme". **Benim kararım:** varsayılan "Pencere gizlenince göster";
  v1'deki davranış buydu.

### 6.7 Tray
- Pencereyi kapatmak (X) uygulamayı kapatmaz, tray'e indirir; engine çalışmaya devam eder.
- Bu durum için sessiz bir bilgi **sadece ilk seferde** gösterilir
  (v1'de her kapatışta çıkıyordu).
- Menü:
  - Göster/Gizle
  - Başlat/Duraklat (o anki sayacın adıyla)
  - Mini pencere
  - Çıkış
- İpucu metni o anki süreyi gösterir. Gerçek çıkış sadece "Çıkış" ile olur.
- Tray'i olmayan Linux masaüstlerinde (ör. eklentisiz GNOME), pencereyi
  kapatmak uygulamayı gizleyip erişimsiz bırakmamalı. **Benim kararım:** Tray
  yoksa X pencereyi küçültür, gizlemez.

---

## 7. Ayrıntı ekranları (ActivityWatch seviyesi)

Bu ekranların görselleri her biri kendi plan adımına gelince çizilip
onaylatılacak. Burada ne içerdikleri sabitlenir.

Ortak üst çubuk:
- tarih gezintisi (‹ Bugün ›, takvimden seçim),
- aralık (Gün / 7 gün / 30 gün),
- filtreler: kategori, boşta süreyi gizle/göster.

### 7.1 Aktivite
- Özet sayılar: aktif süre, Çalışma, Çalışma dışı, boşta.
- **En çok kullanılan uygulamalar** (ikon + dostane ad + süre + oran çubuğu).
- **En çok görülen pencere başlıkları.**
- **Kategoriler:** liste/ağaç görünümü ve bir hiyerarşi grafiği (ör. sunburst).
- **Saatlik dağılım:** günün saatlerine göre, kategoriye göre yığılmış çubuklar.
  7/30 günde gün bazında çubuklar ve trend.
- **Sayaç oturumları:** Serbest ve odak oturumları listesi. v1 bunları
  kaydediyor ama hiç göstermiyordu.
- O günün notu (düzenlenebilir).
- **Manuel düzeltme** (benim kararım: neyin düzeltilebildiği):
  - **Sayaç oturumları:** silinebilir, süresi düzenlenebilir.
  - **Elle eklenen süre** (ör. "kitaptan 1 saat"): eklenir, düzenlenir,
    silinir. **Açıkça bir kategori ya da odak seçilerek** girilir. Böylece
    v1'deki "etiket whitelist'te değilse sayılmaz" sorunu kalkar.
  - **Pasif takip:** tek bir aralık (Zaman Çizelgesi'nden) ya da bir
    uygulamanın o günkü süresi (Aktivite'den) silinebilir, düzenlenmez.
  - Düzeltmeler ham veriyi ezmez. Ayrı saklanır ve tüm özetlere (Bugün,
    Aktivite, Zaman Çizelgesi, dışa aktarma) sorgu anında uygulanır.
  - Odak seçilerek eklenen süre v2.0'da o odağın bugünkü toplamına ve
    halkaya eklenir. Ama **ölçülen saniye ile elle eklenen ayrı tutulur**.
    v2.1 kilidinin elle ekleneni sayıp saymayacağı o sürümde kararlaştırılır
    (elle süre yazarak kilidi açmak mümkün olmasın diye).

### 7.2 Zaman Çizelgesi
- Yatay zaman ekseninde şeritler (swimlane):
  - uygulamalar (kategori rengiyle),
  - aktif/boşta,
  - sayaç oturumları (Serbest / odak adı).
- Üzerine gelince uygulama, pencere başlığı, başlangıç–bitiş ve süre görünür.
- Yakınlaştırma (bütün gün → saatler). Varsayılan aralık tek gün.

### 7.3 Kategoriler
- Renkli, hiyerarşik ağaç (ör. Çalışma › Programlama).
- **Kurallar:**
  - basit mod: "uygulama adı / pencere başlığı şunlardan biriyle başlayan bir kelime içeriyor" (birden çok kelime; bkz. "Eşleşme" aşağıda);
  - gelişmiş mod: düzenli ifade (regex); büyük/küçük harf seçeneği.
- **Eşleşme (2026-12-21):** Kural kelimesi bir kelimenin başında eşleşir;
  büyük/küçük harf ve Türkçe İ/ı farkı yok sayılır. "Anki", "Banking"
  içinde eşleşmez; "ders", "Dersler" ile eşleşir. Sembolle başlayan örüntü
  (ör. ".pdf") her yerde eşleşir.
- Hazır kategori seti ilk açılışta gelir (10 kategori): Çalışma
  (Programlama, Belgeler, Tasarım, Öğrenme), İletişim, Eğlence (Oyun, Video
  ve müzik, Sosyal medya). Kelime listeleri planın Görev 1 tablosundadır.
  Hazır kategoriler çevrilmiş adla görünür, kullanıcı yeniden adlandırana
  kadar. Hiçbir kurala uymayanlar "Sınıflandırılmamış" olur.
- **Benim kararım:** Çalışma kategorisi yeniden adlandırılabilir ve
  düzenlenebilir ama silinemez. "Bugün" kartı ve hazır Çalışma odağı ona bağlı.
- Bir uygulama birden fazla kurala uyarsa en derin (en özel) kategori
  kazanır. Eşitlikte sıralamada önce gelen kazanır (builder kesinleştirir).
- Kurallar sorgu anında uygulanır (§4.4).
- Bu bir değişiklik: v1'in "pencere başlığı saklanır ama filtrelemede
  kullanılmaz" kuralı kalkar. Kategori kuralları başlığa da bakabilir.
  CLAUDE.md buna göre güncellenecek.

### 7.4 Dışa aktarma
- Seçili tarih aralığı CSV ya da JSON olarak dışa aktarılır. İçerik: ham
  zaman aralıkları (uygulama, başlık, kategori, başlangıç, bitiş), günlük
  özetler, oturumlar, notlar.

### 7.5 Ayarlar
| Grup | İçerik |
|---|---|
| Genel | Dil (TR/EN; varsayılan sistem dili, desteklenmiyorsa EN), açılışta başlat, kapatınca tray'e indir, güncellemeleri denetle |
| Takip | Boşta eşiği: varsayılan 5 dk, kullanıcı değiştirir (benim kararım: 1–60 dk arası); pencere başlıklarını kaydet (varsayılan açık); uygulama ad düzeltmeleri |
| Mini pencere | Görünme davranışı (§6.6) |
| Görünüm | Açık / Koyu / Sistem |
| Veri | Dışa aktar, veri klasörünü aç, v1 içe aktarma durumu |

- "Açılışta başlat" anahtarı gerçek durumu gösterir. Sisteme yazılamazsa
  açık görünmez, hata söylenir (v1'de kayıt başarısız olsa da "açık" kalıyordu).
- **Benim kararım:** "pencere başlıklarını kaydet" ayarı eklendi. Başlıklar
  özel bilgi içerebilir. Kapatılırsa başlığa bakan kategori kuralları ve
  başlık listesi boş kalır.

---

## 8. Mimari

### 8.1 Katmanlar
```
React + TypeScript arayüz (webview)      ← sadece gösterir, komut gönderir
        ▲ olaylar (state)      │ komutlar (invoke)
Tauri kabuğu (src-tauri)                 ← pencereler, tray, eklentiler, IPC
        │
Rust çekirdek (Tauri'den bağımsız)       ← engine, takip, idle, kategoriler, veritabanı, içe/dışa aktarma
        │
Platform katmanı (trait + sistem başına uygulama)  ← önplan penceresi, boşta süresi, uygulama adı/ikonu
```
- **Engine / UI ayrımı (en kritik kural, aynen geçerli):** Engine Rust'ta,
  pencerelerden bağımsız yaşar. UI hiçbir zaman kendi sayacını tutmaz;
  engine'den gelen durumu gösterir. Tek doğruluk kaynağı engine'dir. Ana
  pencere ve mini pencere aynı olayları dinler.
- **Benim kararım:** Çekirdek mantık Tauri'ye bağımlı olmayan ayrı bir Rust
  crate'inde durur (`core`). Böylece sahte saat ve sahte platformla hızlı test
  edilir, okunması ve incelenmesi de kolaylaşır. Tauri kabuğu ince kalır.
- Engine her saniye (ve durum değişince) anlık durumu yayınlar: sayaç türü,
  çalışıyor/sayıyor, gösterilen süre, halka oranı, önplandaki uygulama,
  boşta mı, hedef bilgisi.
- **Tek örnek:** İkinci kez açılınca mevcut pencere öne gelir.

### 8.2 Veri
- SQLite, şema sürümlü (migration). Veritabanı ve config kullanıcıya özel
  uygulama veri klasöründe durur (Tauri'nin sistem başına app-data dizini,
  kimlik `io.github.nurican1912.studytracker`). Proje klasöründe tutulmaz;
  paket geliştiricinin verisini içermez.
- **Benim önerim, builder kesinleştirir:** Pasif takip **zaman aralıkları**
  olarak saklanır (başlangıç, bitiş, uygulama, başlık). Aynı uygulama ve
  başlık kesintisiz sürdükçe son aralık uzatılır. Zaman Çizelgesi bunu
  gerektiriyor; v1 sadece günlük toplam tutuyordu. Boşta/aktif durumu da aralık olarak saklanır.
- Günlük toplamlar aralıklardan sorguyla hesaplanır. Gerekirse önbelleklenir.
- Sayaç oturumları: tür (Serbest/odak id + ad kopyası), başlangıç, bitiş,
  içindeki sayılan dilimler, sayılan saniye.
- Odak günlük sayılan saniyesi gün bazında ayrıca tutulur (v2.1 kilidi
  için; §7.1). `focus_days` tablosunda ölçülen (`counted_ms`) ve elle girilen (`manual_ms`)
  süre ayrı tutulur; elle girilen Plan 3'ten itibaren yazılır (2026-12-21).
- Notlar gün bazında. Manuel düzeltmeler ayrı tabloda, kaynak veriyi ezmeden.
- Çökme güvenliği: veriler birkaç saniyede bir diske yazılır, WAL modu
  kullanılır. Çökmede en fazla birkaç saniye kaybolur.
- Önbellekteki uygulama adı süreç kimliğine (PID) göre değil, süreç
  kimliği + başlangıç zamanı ya da yürütülebilir dosya yoluna göre tutulur.
  v1'de PID yeniden kullanılınca yanlış ad gösteriliyordu.

### 8.3 Platform katmanı
- Tek trait. Okunanlar: önplandaki uygulama (kimlik, dostane ad, pencere
  başlığı, yürütülebilir dosya yolu), boşta süresi, uygulama ikonu.
- Uygulama kimliği:
  - Windows: exe adı (ör. `Code.exe`);
  - macOS: bundle kimliği / uygulama adı;
  - Linux: WM_CLASS / süreç adı.
- Dostane ad ve ikon sistemden alınır:
  - Windows: exe sürüm bilgisi + exe ikonu;
  - macOS: bundle adı + ikonu;
  - Linux: `.desktop` dosyası + ikon teması.
  - Kullanıcının ad düzeltmeleri bunların önüne geçer.
  - İkon bulunamazsa baş harfli renkli kare gösterilir. v1'deki bozuk isimler böylece düzelir.
- Aday crate'ler (plan adımı 1'de doğrulanacak):
  - `active-win-pos-rs` ya da `x-win`: önplan penceresi;
  - `user-idle`: boşta süresi;
  - yedek yol: `windows` crate (GetForegroundWindow, GetLastInputInfo).
- **Desteklenmeyen ortam** (ör. Wayland'da önplan okunamıyorsa):
  - Uygulama çökmez.
  - Ana ekranda, kartların üstünde ayrı bir satırda sessiz bir bilgi çıkar:
    "Bu sistemde otomatik takip desteklenmiyor".
  - Serbest çalışır; odaklar başlatılamaz ve nedeni açıklanır.
- macOS'ta pencere başlığı izni yoksa takip uygulama adıyla devam eder. Ayarlarda izni verme yolu gösterilir.

### 8.4 Uluslararasılaştırma
- Dil başına bir dosya (ör. `locales/tr.json`, `locales/en.json`). Yeni dil
  eklemek = yeni dosya. CONTRIBUTING bunu anlatır.
- Tarih, saat ve süre biçimleri dile göre ayarlanır ("3sa 12dk" / "3h 12m").
- Tray menüsü ve sistem bildirimleri de çevrilir (Rust tarafı aynı dosyaları kullanır ya da kendi kopyasını tutar, builder seçer).
- Uygulama adları çevrilmez. v1'de İngilizce arayüzde Türkçe dostane adlar çıkıyordu.

### 8.5 Performans hedefleri (benim kararım)
- Boştayken CPU ≈ %0–1.
- Kurulum paketi Windows'ta ~15 MB'ın altında.
- Engine'in saniyelik işi milisaniyeler sürmeli.
- 30 günlük Aktivite görünümü bir saniyenin altında açılmalı.

### 8.6 Açık kaynak altyapısı
- **Benim kararım:** README İngilizce, ayrıca `README.tr.md`.
- README içeriği: ekran görüntüleri, özellikler, üç sistem için kurulum,
  imzasız paket uyarıları, macOS "beta", kaynaktan derleme.
- **CONTRIBUTING** (kısa): geliştirme ortamı kurulumu, dil ekleme, PR akışı.
  SPEC §10'daki "katkı altyapısı eklenmeyecek" kararı kaldırıldı.
- LICENSE MIT olarak kalır.
- GitHub Actions:
  - her PR'da üç sistemde derleme + test (Rust testleri, arayüz testleri, lint);
  - etiketle tetiklenen yayın akışı: msi/nsis, dmg, AppImage/deb; imzasız;
    güncelleyici için `latest.json`.
- Tauri güncelleyicisinin imza anahtarı (işletim sistemi kod imzalamasından
  ayrı, ücretsiz) GitHub Secrets'ta tutulur.

---

## 9. v1 verisinin içe aktarımı

- İlk açılışta v1 veri klasörü (Windows: `%APPDATA%\StudyTracker`) varsa ve
  v2 veritabanı boşsa otomatik çalışır. v1 veritabanı **salt okunur**
  açılır; v1 dosyalarına hiçbir şey yazılmaz.
- Eşleme:
  | v1 | v2 |
  |---|---|
  | `app_usage`, `title_usage` (günlük toplamlar) | Günlük toplam olarak içe alınır. Aktivite'de görünür; zaman aralığı olmadığı için Zaman Çizelgesi'nde görünmez. |
  | `sessions` | Sayaç oturumları (`plain` → Serbest, `focus` → Çalışma odağı) |
  | `productive_time` | Çalışma odağının günlük sayılan saniyesi |
  | `daily_notes` | Notlar |
  | config `whitelist` | Çalışma kategorisine "uygulama adı eşittir" kuralları |
  | config `default_goal_seconds` | Çalışma odağının hedefi |
  | config `friendly_names` | Uygulama ad düzeltmeleri |
  | config `idle_threshold_minutes`, `mini_widget_pos`, `autostart`, `language` | Karşılık gelen ayarlar |
- **Benim kararım:** v1'deki gün bazlı `daily_goal` satırları alınmaz; geçmiş ekranları geçmiş hedefi göstermiyor.
- Bittiğinde tek seferlik sessiz bir bilgi gösterilir: "v1 verilerin içe
  aktarıldı". Hata olursa v2 boş başlar, hata Ayarlar › Veri'de görünür ve
  uygulama çökmez.
- İçe aktarma tek seferliktir, yeniden çalıştırma düğmesi yok. Kullanıcı
  v1'i bir beta gibi görüyor; v2 kurulduktan sonra v1'e dönüş senaryosu
  desteklenmez.
- **Benim kararım:** Geliştirme derlemeleri ayrı bir uygulama kimliği ve
  veri klasörü kullanır (ör. `io.github.nurican1912.studytracker.dev`).
  Böylece deneme verisi gerçek veriye karışmaz.

---

## 10. v1 eşdeğerlik listesi

| v1 | v2 karşılığı |
|---|---|
| Düz kronometre | Serbest (§6.3) |
| Odak-kilitli kronometre + whitelist | Odak presetleri: sayılan ya da sayılmayan uygulamalar + kategoriler, hedef (§6.4) |
| Pasif takipçi (uygulama + başlık) | Zaman aralıkları (§8.2) |
| Boşta tespiti (varsayılan 5 dk) | Odak + pasif takip durur, Serbest durmaz. Yeni: eşik süresi geriye dönük silinir; eşik ayarlanabilir; ekran kilidinde hemen durur (§6.3) |
| Günlük log, çalışma/çalışma dışı ayrımı | "Bugün" kartı + Aktivite |
| Notlar | Ana ekran not alanı (otomatik kayıt) + Aktivite |
| Günlük hedef + ilerleme | Odak başına hedef + halka |
| Geçmiş / grafikler | Aktivite 7/30 gün |
| Manuel düzeltme | Aktivite'de düzeltme (§7.1) |
| Mini widget | Yeniden tasarlanmış mini pencere (§6.6) |
| System tray | Genişletilmiş tray (§6.7) |
| Tek örnek | Tauri single-instance |
| Windows açılışında başlat | Üç sistemde otomatik başlatma |
| Dostane isimler | Sistemden ad + ikon + kullanıcı düzeltmesi |
| Veri app-data'da, temiz ilk açılış | Aynı |
| Üretken saniye persist'i | Odak başına günlük sayılan saniye |
| Boş `enforcement/` sınırı | Aynı (§11) |

**v1 hataları, tasarım gereği kapananlar:**
- kaydedilmemiş not kaybı;
- PID yeniden kullanımında yanlış uygulama adı;
- her kapatışta tray bildirimi;
- başarısız kayıtta "açık" görünen otomatik başlatma;
- whitelist dışı etikette sayılmayan manuel süre;
- gösterilmeyen oturumlar;
- İngilizce arayüzde Türkçe uygulama adları.

---

## 11. Gelecek sürümler için açık bırakılan yollar

- **v2.1 kilidi:**
  - Rust çekirdeğinde no-op bir `enforcement` modülü bulunur (trait + boş uygulama).
  - Odak başına günlük sayılan saniye temiz tutulur.
  - "Sayılmaz" odağının listesi kilidin listesine dönüşecek, örneğin "Ders
    hedefi dolana kadar Steam ve Discord kilitli". Kilit odağa bağlanır;
    Odaklar kartları ve düzenleyici buna yer bırakır.
- **v2.2 Chrome eklentisi:**
  - Aralık şemasında ileride site/URL bilgisi eklenebilecek esneklik bırakılır.
  - Eklentiyle iletişim için yerel bir HTTP portu yerine Chrome native
    messaging düşünülecek. Şimdi hiçbir şey inşa edilmez.

---

## 12. Test ve doğrulama

- **Rust çekirdek:**
  - test-driven development, sahte saat + sahte platform;
  - kapsam: sayaç kuralları, boşta, uyku boşluğu, gece yarısı bölünmesi,
    odak sayılır/sayılmaz mantığı, kategori eşleşmesi, migration, v1 içe aktarma
    (örnek v1 veritabanıyla).
- **Arayüz:** bileşen testleri (halka oranları, Odak kartı klavye gezintisi,
  düğme durumları, not otomatik kaydı). Kolon genişlikleri ve halka boyu
  ekran görüntüsüyle kontrol edilir (720×600, açılış boyutu, tam ekran);
  test ortamı sayfa düzenini hesaplamaz.
- **Gerçek uygulama:**
  - Windows'ta elle doğrulama ve ekran görüntüsü kontrolü;
  - Linux'ta Hyper-V Ubuntu'da (X11 ve Wayland ayrı ayrı);
  - macOS sadece CI.
- **Erişilebilirlik turu:** klavyeyle tam gezinme, odak halkaları, kontrast,
  azaltılmış hareket.

---

## 13. Önerilen inşa sırası (plan bunu inceltecek)

Her adım çalışır halde biter.

0. Hazırlık (yazılım dışı): Rust + C++ Build Tools kurulumu (onaylandı),
   CLAUDE.md ve SPEC.md'nin yeni yığına göre yeniden yazılması, v1.0.0
   yayını (kullanıcı exe'yi test edince, bağımsız).
1. İskelet: Tauri uygulaması, `core` crate, üç sistemde CI derlemesi (erken,
   sistem sorunlarını erken yakalamak için), tasarım token'ları, Inter, temalar.
2. Platform katmanı + pasif takip + boşta + SQLite aralıkları
   (önce Windows; macOS/Linux uygulamaları CI'da derlenir).
3. Engine sayacı (Serbest) + Sayaç ekranı (halka, düğmeler, kartlar, not) + tray + tek örnek.
   Ardından ana ekran düzeni C + turkuaz + "Bu hafta" kartı (2026-12-17).
4. Odak modeli + Odak kartı + Odaklar sayfası + odak düzenleyici (mockup onayıyla) + hazır Çalışma kategorisi/odağı.
5. Kategoriler + kural düzenleyici + hazır set.
6. Aktivite (özet, grafikler, gün/7/30, oturumlar, not, manuel düzeltme).
7. Zaman Çizelgesi.
8. Mini pencere + Ayarlar + otomatik başlatma + güncelleyici.
9. v1 içe aktarma + dışa aktarma.
10. Dil dosyalarının tamamlanması, erişilebilirlik turu, README/CONTRIBUTING, yayın akışı → **v2.0.0**.

Python v1 kodu v2 eşdeğerliğe ulaşınca depodan kaldırılır (v1.0.0 etiketinde durur).

---

## 14. Çalışma düzeni (skill'ler)

Bu bölüm CLAUDE.md yeniden yazılınca oraya taşınacak.

| Aşama | Skill |
|---|---|
| Fikir → tasarım | superpowers:brainstorming |
| Tasarım → plan | superpowers:writing-plans |
| Uygulama | superpowers:using-git-worktrees → superpowers:subagent-driven-development; superpowers:test-driven-development + ponytail |
| Hata | superpowers:systematic-debugging |
| Arayüz | ui-ux-pro-max (ana) + satır içi mockup'lar; grafikler için dataviz |
| Gerçek uygulamada görme | run (ekran görüntüsüyle doğrulama) |
| Bitirme | verification-before-completion, code-review, security-review, simplify → superpowers:finishing-a-development-branch |
| Dönemsel | ponytail-audit, ponytail-debt |

Dil sunucuları: rust-analyzer-lsp, typescript-lsp (proje kapsamında kurulu).

---

## 15. Builder'a bırakılanlar

- Crate ve kütüphane seçimleri. Plan adımı 1'de doğrulanır; yeni bağımlılık
  listesi kullanıcı onayına sunulur. Arayüz için öngörülen: React + TS +
  Vite, Tailwind + shadcn/ui (Radix), Lucide ikonları, bir i18n kütüphanesi,
  grafik kütüphanesi ya da elle SVG.
- Kesin veritabanı şeması, migration aracı, IPC komut ve olay biçimi.
- Klasör yapısının ayrıntısı. Önerilen: `src/` arayüz, `src-tauri/` kabuk,
  `crates/core` çekirdek.
- Hazır kategori seti: karar verildi, hazır kategoriler, kuralları ve
  eşitlik çözümü (en derin kategori, sonra ağaç sırası, sonra kural sırası)
  şemayla yüklenir. Açık kalanlar: kelime listesinin genişletilmesi, sembolle
  başlayan kuralların (`/ X`) daraltılması, ikisi de Plan 3'ün kural
  düzenleyicisiyle.
- Animasyon süreleri, dar pencere kırılım noktası, büyütme oranının üst sınırı.
- Zaman Çizelgesi'nin çizim tekniği (SVG/canvas) ve yakınlaştırma ayrıntısı.
- Test araçları ve CI ayrıntıları.

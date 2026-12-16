# CLAUDE.md — Proje Bağlamı (Claude Code bunu otomatik okur)

Bu dosya projenin sabit kararlarını özetler. Kod yazmadan önce bunu ve
tasarım spec'ini oku: `docs/superpowers/specs/2026-12-16-studytracker-v2-design.md`.
Çelişki varsa spec geçerlidir. Spec'te belirsiz ya da riskli bir nokta varsa
**dur ve sor**, tahminle ilerleme.

---

## Ne inşa ediyoruz

Windows, Linux ve macOS için **kişisel kullanımlık, açık kaynak** bir
masaüstü çalışma-takip uygulaması. Üç sistem:

1. **Sayaç:** Serbest (duvar saati) ve Odak (sadece odağın saydığı uygulama önde iken sayar).
2. **Pasif takip:** Arka planda, hangi uygulama kaç saniye önplandaydı.
3. **Ayrıntı ekranları:** Aktivite, Zaman Çizelgesi, Kategoriler, dışa aktarma, ayarlar.

Bu bir **yardımcı araç**, bir bekçi değil. Azarlamaz, suçluluk üretmez.

| Sürüm | İçerik |
|---|---|
| v1.0.0 | Python sürümü; etiketlenir, `.exe` ile yayımlanır. |
| **v2.0** | Tauri ile yeniden yazım: v1 eşdeğerliği + yeni arayüz + ayrıntı ekranları + TR/EN + v1 verisini içe aktarma. |
| v2.1 | Kilit: hedef dolana kadar seçili masaüstü uygulamaları/kategorileri açılamaz. |
| v2.2 | Chrome eklentisi: site bazında takip, sonra site kilidi. |

v2.1 ve v2.2 şimdi **inşa edilmez**; sadece yol açık bırakılır (spec §11).

---

## Teknoloji (sabit)

- **Tauri 2** kabuğu; çekirdek **Rust**, arayüz **React + TypeScript + Vite + Tailwind v4**.
- Cargo workspace: `crates/core` (engine, veritabanı, kurallar), `crates/platform` (işletim sistemi), `src-tauri` (kabuk, tray, IPC).
- SQLite (`rusqlite`, bundled), `x-win`, `user-idle`; ikonlar Lucide, yazı tipi Inter (yerel, CDN yok).
- **Yeni bağımlılık eklemeden önce sor.** Plan'daki bağımlılık listesi dışına çıkma.

---

## Mimarinin kalbi: Engine / UI ayrımı

- **Engine** Rust tarafında kendi thread'inde yaşar. Pencere gizlense, küçülse,
  tray'e insin; engine durmaz.
- **UI** hiçbir zaman kendi sayacını tutmaz, `setInterval` ile süre artırmaz.
  `engine:snapshot` olayını dinler, komut çağırır, gösterdiği her süre snapshot'tan
  ya da sorgudan gelir.
- **Tek doğruluk kaynağı engine'dir.** Zaman, sayaç, mod tek yerde tutulur.

---

## Zaman kuralları (ayrıntı: spec §6.3)

- **Serbest** duvar saatini sayar; boşta ya da ekran kilidi onu durdurmaz.
- **Odak** sadece sayaç çalışırken, önde odağın saydığı uygulama varken ve kullanıcı boşta değilken sayar.
- **Pasif takip** engine çalıştıkça, seçili moddan bağımsız sayar.
- **Boşta süresi geriye dönük silinir:** eşik dolunca son girişten beri geçen süre takipten ve odaktan geri alınır.
- **Ekran kilidi:** odak ve pasif takip hemen durur, Serbest sayar.
- **Uyku / saat sıçraması** sayılmaz; çalışıyor/duraklatılmış durumu korunur. Süre gerçek zaman farkıyla ölçülür, tick sayılarak değil.
- Aynı anda tek sayaç çalışır. Açılışta duraklatılmış Serbest ile başlanır.

---

## Guardrail'ler

**Kalıcı yasaklar:**
- Pomodoro / mola döngüsü yok.
- Gamification yok: streak, rozet, puan, kutlama animasyonu.
- Bulut yok: hesap, senkron, çoklu cihaz, giriş.
- Bildirim spam'i yok; en fazla sessiz, minimal geri bildirim.
- Telemetri yok. Tek ağ isteği: güncelleme denetimi (GitHub Releases); ayarlardan kapatılabilir, onaysız kurulmaz (spec §3).

**Sürüme bağlı:**
- Kilit v2.1'de, Chrome eklentisi v2.2'de gelir. O zamana kadar inşa edilmez.
- Pencere başlıkları okunur, saklanır ve kategori kurallarında kullanılabilir.
- CONTRIBUTING / katkı serbesttir.

---

## Veri

- Veri Tauri `app_data_dir()` altında `studytracker.db` dosyasındadır; proje klasöründe asla.
- Uygulama kimliği `io.github.nurican1912.studytracker`; geliştirme derlemeleri `.dev` ekli kimliği kullanır (spec §9), gerçek veriye dokunmaz.
- v1 Python kodu (`studytracker/`, `main.py`) **donduruldu**; dokunma. v2 eşdeğerliğe ulaşınca silinecek.

---

## Platform soyutlaması

Önplan pencere, boşta süresi ve ekran kilidi `core::platform::Platform`
trait'i arkasındadır; uygulama `crates/platform` içindedir. Bir ortam
desteklenmiyorsa (ör. Wayland) zarifçe geri çekil: özelliği kapat, çökme.

---

## Dil

UI metni **sadece** `src/locales/tr.json` ve `src/locales/en.json` içinden gelir
(TR + EN). Varsayılan sistem dilidir: `tr*` → TR, diğerleri → EN.
Kod, yorumlar ve tanımlayıcılar **İngilizce**.

---

## Çalışma tarzı

- **Kod yazmadan önce mantığı kısaca açıkla**, sonra yaz.
- **Dürüst ol**, gereksiz onaylama yapma. Karar riskliyse dur ve sor.
- **Her adım çalışır durumda bitmeli.** Adımları plan sırasıyla ilerlet.
- Elle test sadece Windows'ta; macOS sadece CI.
- UI UX Pro Max'in `design`, `brand`, `banner-design`, `slides` skill'leri **kullanılmaz**.
- Commit'ler sadece çalışma dalına. **Push ve PR kullanıcıya sorularak** yapılır.
- `.claude/` altındakini commit'leme.

### Skill'ler (spec §14)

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

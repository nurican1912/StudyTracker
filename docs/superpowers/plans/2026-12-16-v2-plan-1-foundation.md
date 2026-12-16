# StudyTracker v2, Plan 1: Temel + Serbest Sayaç Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tauri 2 ile çalışan ilk dikey dilim. Uygulama üç sistemde derlenir. Arka planda önplan uygulamasını boşta/kilit/uyku kurallarıyla SQLite'a kaydeder. Sayaç ekranında Serbest kronometre, halka, "Bugün", "En çok kullanılan" ve not alanı çalışır. Tray ve tek örnek koruması vardır.

**Architecture:** Rust workspace üç crate'ten oluşur:
- `crates/core`: Tauri'den bağımsız engine, takip, kronometre ve SQLite. Sahte saat ve sahte platformla test edilir.
- `crates/platform`: x-win, user-idle ve Windows kilit okuması.
- `src-tauri`: ince kabuk. Engine'i 1 Hz'lik bir thread'de çalıştırır, `engine:snapshot` olayı yayınlar, komutları alır, tray'i yönetir.
React + TS arayüz sadece snapshot'ları gösterir ve komut gönderir.

**Tech Stack:**
- Rust: Tauri 2, rusqlite (bundled) + rusqlite_migration, serde, anyhow, x-win 5.x, user-idle 0.6, windows crate (sadece Windows).
- Arayüz: React + TypeScript + Vite, Tailwind CSS v4, lucide-react, @fontsource-variable/inter.
- Test: Vitest + Testing Library + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-16-studytracker-v2-design.md` (kısaca "spec"). Onaylı görsel: `docs/superpowers/specs/assets/2026-12-16-home-mockup.html`.

---

## Plan dizisi (v2.0)

Spec tek bir plana sığmayacak kadar büyük; v2.0 dört plana bölündü. Her plan kendi başına çalışan bir uygulama bırakır. Sonraki plan, bir önceki bitince gerçek koda bakılarak yazılır.

| Plan | Kapsam (spec §13 adımları) |
|---|---|
| **1 (bu)** | Hazırlık, iskelet, CI, platform + pasif takip + boşta/kilit, Serbest sayaç, Sayaç ekranı, tray, tek örnek (0–3) |
| 2 | Odak modeli, seçici, Odaklar sayfası + düzenleyici, kategoriler + kural düzenleyici; "Bugün" kartında Çalışma ayrımı (4–5) |
| 3 | Aktivite + Zaman Çizelgesi + manuel düzeltme (6–7) |
| 4 | Mini pencere, Ayarlar, otomatik başlatma, güncelleyici, v1 içe/dışa aktarma, macOS/Linux platform tamamlama (kilit, isim/ikon, Wayland, tray yokluğu), README/CONTRIBUTING, yayın akışı → v2.0.0 (8–10) |

**Bu planda bilerek olmayanlar:**
- odak, kategori, seçici menüsü (Plan 2);
- "Tüm aktivite →" bağlantısı ve kenar çubuğundaki canlı süre (hedef sayfaları Plan 2–3'te geliyor);
- mini pencere ikonu (Plan 4).

"Bugün" kartı bu planda **Aktif / Boşta** gösterir. Aktif, Plan 2'de Çalışma / Çalışma dışı diye ayrılır.

## Global Constraints

- Hedef sistemler Windows, Linux, macOS. Elle test sadece Windows'ta; macOS sadece CI.
- Uygulama kimliği `io.github.nurican1912.studytracker`. Geliştirme derlemeleri `io.github.nurican1912.studytracker.dev` kullanır (spec §9).
- Veri Tauri `app_data_dir()` altında `studytracker.db` dosyasında durur, proje klasöründe asla durmaz.
- Engine/UI kuralı: Arayüz kendi sayacını tutmaz, setInterval ile süre artırmaz. Gösterdiği her süre engine snapshot'ından ya da sorgudan gelir.
- Arayüz metinleri sadece `src/locales/tr.json` ve `src/locales/en.json` üzerinden gelir. Kod, yorum ve tanımlayıcılar İngilizce.
- Varsayılan dil sistem dilidir: `tr*` → TR, diğerleri → EN.
- Tasarım token'ları (spec §5):
  - açık: `bg #FAFAFA · side #F4F4F5 · card #FFFFFF · fg #18181B · muted-fg #71717A · border #E4E4E7 · soft #EDEDF0 · track #EDEDF0 · accent #0F766E · on-accent #FFFFFF · g1 #3CC4B4 · g2 #0F766E`
  - koyu: `bg #1E1E1E · side #181818 · card #252526 · fg #E6E6E6 · muted-fg #9D9D9D · border #333335 · soft #2D2D30 · track #2A2A2D · accent #2DD4BF · on-accent #042F2E · g1 #0E7C72 · g2 #5EEAD4`
- Inter ve ikonlar uygulamayla gelir (CDN yok). İkonlar Lucide, emoji yok.
- Köşeler 6–8 px, sayaç düğmeleri 12/14 px. Gölge yok; tek istisna diyalog.
- Her etkileşimli öğe klavyeyle erişilebilir ve görünür odak halkası taşır. Sadece ikonlu düğmelerde `aria-label` ve kısayollu tooltip bulunur.
- `prefers-reduced-motion` açıksa animasyon yok.
- Serbest boşta ya da ekran kilidinde durmaz. Uyku boşluğu sayılmaz, çalışıyor/duraklatılmış durumu korunur (spec §6.3).
- Pasif takip kuralları:
  - boşta süresi son girişe kadar geriye dönük silinir;
  - ekran kilidinde takip hemen durur;
  - uyku ve saat sıçramaları sayılmaz.
- Bu planda ağ isteği ve telemetri yok.
- Yeni bağımlılıklar sadece aşağıdaki "Bağımlılıklar" listesinden eklenir. Liste dışı bir şey gerekirse kullanıcıya sorulur.
- Yasaklar: Pomodoro, gamification, bulut/senkron, bildirim spam'i. UI UX Pro Max'in `design`, `brand`, `banner-design` ve `slides` skilleri kullanılmaz.
- Commit'ler çalışma dalına yapılır. Push ve PR sadece kullanıcıya sorularak yapılır.

## Bağımlılıklar (planla birlikte onaya sunulur)

| Yer | Paket | Neden |
|---|---|---|
| core | `rusqlite` (feature `bundled`), `rusqlite_migration` | SQLite + şema sürümleme |
| core | `serde` (derive), `anyhow` | snapshot serileştirme, hata taşıma |
| core (dev) | `tempfile` | dosya tabanlı veritabanı testi |
| platform | `x-win` 5.x | önplan penceresi + uygulama ikonu (3 sistem) |
| platform | `user-idle` 0.6 | boşta süresi |
| platform (Windows) | `windows` (Win32_System_RemoteDesktop, Win32_Foundation) | ekran kilidi |
| src-tauri | `tauri` (feature `tray-icon`), `tauri-build`, `tauri-plugin-single-instance`, `serde_json` | kabuk, tray, tek örnek |
| arayüz | `react`, `react-dom`, `@tauri-apps/api` | arayüz + IPC |
| arayüz | `@fontsource-variable/inter`, `lucide-react` | yerel yazı tipi + ikonlar |
| arayüz (dev) | `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/vite`, `@tauri-apps/cli` | derleme |
| arayüz (dev) | `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` | test |

Bilerek eklenmeyenler:
- i18n kütüphanesi: ~30 satırlık yerel `t()` yeterli.
- shadcn/Radix: Plan 2'de menü ve diyalog gerekince değerlendirilecek.
- tarih/saat kütüphanesi: gün aralıklarını arayüz hesaplayıp ms olarak gönderiyor.
- log eklentisi: Plan 4'e kaldı.

## Review Focus

1. **Duvar saati geri ya da ileri sıçrarsa** (NTP, elle saat değişimi): Negatif ya da sıfırın altında süre oluşmamalı, sıçrama boşluk sayılmalı. Testler: Task 5 `clock_going_backwards_starts_fresh_without_negative_spans`, Task 6 `backwards_clock_is_treated_as_gap`.
2. **Uygulama sayaç çalışırken çöker ya da öldürülürse:** Sonraki açılışta açık kalan oturum son dilimin bitişinde kapanmalı. Test: Task 6 `dangling_session_is_closed_on_recovery`.
3. **Önde pencere yoksa** (masaüstü, UAC, kilit ekranı geçişi): Açık aralık kapanmalı, sahte uygulama kaydı oluşmamalı. Test: Task 5 `no_foreground_window_closes_span`.
4. **Uygulama, kullanıcı zaten saatlerdir boştayken açılırsa ya da uykudan dönülürse:** Geriye dönük boşta silmesi açılış veya dönüş anından öteye geçmemeli. Testler: Task 5 `idle_reported_at_startup_is_clamped_to_first_tick` ve `idle_after_wake_does_not_reach_before_resume`.
5. **Gece yarısı not alanı açıkken geçerse:** Bekleyen metin eski güne kaydedilmeli, sonra yeni günün notu yüklenmeli. Test: Task 12 `day_change_flushes_pending_text_to_previous_day`.

---

### Task 1: CLAUDE.md'yi v2'ye göre yeniden yaz, SPEC.md'yi kaldır

**Files:**
- Modify: `CLAUDE.md` (baştan yazılır)
- Delete: `SPEC.md` (v1.0.0 etiketinde korunur; yerini spec alır)
- Add (commit): `docs/superpowers/specs/2026-12-16-studytracker-v2-design.md`, `docs/superpowers/specs/assets/2026-12-16-home-mockup.html`, bu plan dosyası
- Modify: `.gitignore` (ekle: `node_modules/`, `target/`, `src-tauri/gen/`)

**Interfaces:** Sonraki tüm görevler bu CLAUDE.md'yi okur.

- [ ] **Step 1: CLAUDE.md'yi yaz.** Türkçe yazılır, şu bölümleri içerir (içerik spec'ten):
  1. Ne inşa ediyoruz: üç sistem, v2 yol haritası tablosu (v2.0/v2.1/v2.2). Spec = `docs/superpowers/specs/2026-12-16-studytracker-v2-design.md`, çelişkide spec'e bakılır, belirsizse dur ve sor.
  2. Teknoloji: Tauri 2; crate'ler `crates/core`, `crates/platform`, `src-tauri`; React + TS + Vite + Tailwind v4. Yeni bağımlılık için önce sor.
  3. Engine/UI ayrımı (Tauri karşılığıyla): Engine Rust thread'inde yaşar; UI `engine:snapshot` dinler ve komut çağırır, kendi sayacı yoktur.
  4. Zaman kuralları: Serbest / odak / pasif takip; boşta geriye dönük; kilit; uyku (spec §6.3'e atıf).
  5. Guardrail'ler:
     - kalıcı yasaklar: Pomodoro, gamification, bulut/senkron/hesap, bildirim spam'i, telemetri;
     - kilit v2.1'de, Chrome eklentisi v2.2'de gelecek; o zamana kadar inşa edilmez;
     - pencere başlıkları kategori kurallarında kullanılabilir;
     - CONTRIBUTING serbest.
  6. Veri: `app_data_dir`; geliştirme kimliği `.dev`; v1 Python kodu (`studytracker/`, `main.py`) donduruldu, v2 eşdeğerliğe ulaşınca silinecek.
  7. Platform soyutlaması: `core::platform::Platform` trait'i; desteklenmeyen ortamda zarif geri çekilme.
  8. Dil: UI metni sadece `src/locales/*.json`; TR + EN; kod İngilizce.
  9. Çalışma tarzı:
     - kod yazmadan önce mantığı kısaca açıkla;
     - dürüst ol;
     - her adım çalışır bitsin;
     - spec §14'teki skill tablosu aynen;
     - UI UX Pro Max kısıtı (`design`/`brand`/`banner-design`/`slides` kullanılmaz);
     - commit sadece çalışma dalına, push/PR kullanıcıya sorularak.
- [ ] **Step 2: Doğrula.** `git grep -n "PySide6\|pywin32\|QTimer" CLAUDE.md` boş dönmeli. Tek istisna v1'in dondurulduğunu anlatan satır olabilir.
- [ ] **Step 3: Commit**
```bash
git rm SPEC.md
git add CLAUDE.md .gitignore docs/superpowers
git commit -m "docs: v2 design spec, plan 1 and CLAUDE.md for the Tauri rewrite"
```

---

### Task 2: Araç zinciri + workspace iskeleti

**Files:**
- Create: `Cargo.toml` (workspace, `members = ["crates/core", "crates/platform", "src-tauri"]`, `resolver = "3"`)
- Create: `crates/core/Cargo.toml`, `crates/core/src/lib.rs`
- Create: `crates/platform/Cargo.toml`, `crates/platform/src/lib.rs`
- Create (tauri init ile): `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
- Create: `src-tauri/tauri.dev.conf.json`, `src-tauri/tauri.macos.conf.json`, `src-tauri/icons/app-icon.svg` (+ `tauri icon` çıktıları)
- Create: `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `src/main.tsx`, `src/App.tsx`, `src/styles/app.css`, `src/test/setup.ts`, `src/App.test.tsx`

**Interfaces:**
- Produces:
  - npm script'leri: `dev`, `build`, `check` (`tsc --noEmit`), `test` (`vitest`), `tauri`, `tauri:dev` (`tauri dev --config src-tauri/tauri.dev.conf.json`).
  - Crate adları: `studytracker-core` (lib `studytracker_core`, feature `testing = []`), `studytracker-platform` (lib `studytracker_platform`), `studytracker` (src-tauri, lib `studytracker_lib`).
  - CSS değişkenleri `--st-bg, --st-side, --st-card, --st-fg, --st-muted-fg, --st-border, --st-soft, --st-track, --st-accent, --st-on-accent, --st-g1, --st-g2`. Açık tema `:root`'ta, koyu tema `@media (prefers-color-scheme: dark)` içinde, değerler Global Constraints'teki gibi. Tailwind `@theme` bunlara bağlanır (ör. `--color-accent: var(--st-accent)`).

- [ ] **Step 1: Araçları kur (onaylandı).**
```powershell
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
rustup component add clippy rustfmt rust-analyzer
```
Yeni bir terminalde `rustc --version` ve `cargo --version` sürüm yazmalı. WebView2 Windows 10'da Edge ile gelir; `tauri dev` açılmazsa kurulmalı.
- [ ] **Step 2: Arayüz iskeleti.**
  - Bağımlılıklar listesindeki arayüz paketlerini `npm i` / `npm i -D` ile kur.
  - `vite.config.ts`:
    - `server: { port: 1420, strictPort: true }`, `clearScreen: false`;
    - eklentiler `react()` ve `tailwindcss()`;
    - `test: { environment: "jsdom", setupFiles: ["src/test/setup.ts"] }`.
  - `src/test/setup.ts`: `@testing-library/jest-dom/vitest` import'u ve `window.matchMedia` için sahte bir uygulama (varsayılan `matches: false`).
  - `src/styles/app.css`: `@import "tailwindcss"`, `@import "@fontsource-variable/inter"`, token'lar, `body { font-family: "Inter Variable", system-ui; background: var(--st-bg); color: var(--st-fg) }`.
- [ ] **Step 3: Failing test yaz** (`src/App.test.tsx`):
```tsx
test("renders the app shell", () => {
  render(<App />);
  expect(screen.getByTestId("app-root")).toBeInTheDocument();
});
```
- [ ] **Step 4:** `npm test -- --run` çalıştır → FAIL (App yok).
- [ ] **Step 5:** `App` bileşenini `<div data-testid="app-root">` olarak yaz. `npm test -- --run` → PASS.
- [ ] **Step 6: Tauri kabuğu.** Şunu çalıştır:
```bash
npx tauri init --ci --app-name StudyTracker --window-title StudyTracker --frontend-dist ../dist --dev-url http://localhost:1420 --before-dev-command "npm run dev" --before-build-command "npm run build"
```
Sonra `tauri.conf.json` dosyasını düzenle:
  - `identifier: "io.github.nurican1912.studytracker"`, `version: "2.0.0"`;
  - ana pencere: `label: "main"`, `width: 960`, `height: 760`, `minWidth: 720`, `minHeight: 680`, `decorations: false`;
  - `app.security.csp: "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'"`.
  
  Diğer dosyalar:
  - `tauri.dev.conf.json`: `{ "identifier": "io.github.nurican1912.studytracker.dev", "productName": "StudyTracker Dev" }`.
  - `tauri.macos.conf.json`: aynı pencere ayarları + `decorations: true`, `titleBarStyle: "Overlay"`, `hiddenTitle: true`.
  - `src-tauri/Cargo.toml`'u kök workspace'e bağla; `studytracker-core` ve `studytracker-platform` path bağımlılıklarını ekle.
- [ ] **Step 7: Uygulama ikonu.** `src-tauri/icons/app-icon.svg` dosyasını oluştur: 1024×1024, `#0F766E` dolgulu yuvarlak kare (rx 224). İçinde beyaz, kalın, uçları yuvarlak ve %75 dolu bir halka yayı olsun (12 yönünden saat yönünde). Ardından `npx tauri icon src-tauri/icons/app-icon.svg` çalıştır.
- [ ] **Step 8: Core smoke test** (`crates/core/src/lib.rs`): `#[test] fn crate_builds() {}`. Sonra `cargo test --workspace` → PASS.
- [ ] **Step 9: Pencere açılıyor mu.** `npm run tauri:dev` "StudyTracker Dev" penceresini açmalı ve sayfa token arka planıyla (#FAFAFA ya da koyu sistemde #1E1E1E) görünmeli. Pencereyi kapat.
- [ ] **Step 10: Commit**
```bash
git add -A -- . ':!.claude' && git status --short   # .claude/settings.json must stay uncommitted (user decision)
git commit -m "chore: scaffold Tauri 2 workspace with core/platform crates and React UI"
```

---

### Task 3: CI (üç sistem)

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:** Consumes Task 2 script'leri.

- [ ] **Step 1: Workflow'u yaz.**
  - Tetikleyiciler: `push` (tüm dallar) + `pull_request`.
  - Matris: `windows-latest`, `macos-latest`, `ubuntu-22.04`.
  - Ortak adımlar: checkout → `actions/setup-node` (node 24, npm cache) → `dtolnay/rust-toolchain@stable` (clippy, rustfmt) → `Swatinem/rust-cache`.
  - Sadece Linux:
    ```
    sudo apt-get update && sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential libssl-dev libxdo-dev libayatana-appindicator3-dev librsvg2-dev libxss-dev libxcb1-dev libxcb-randr0-dev
    ```
  - Ardından: `npm ci` → `npm run check` → `npm test -- --run` → `cargo fmt --all --check` → `cargo clippy --workspace --all-targets -- -D warnings` → `cargo test --workspace` → `npm run tauri build -- --debug --no-bundle`.
- [ ] **Step 2: Doğrula.**
  - **Önce kullanıcıdan push izni al.** Ardından `git push -u origin <dal>` ve `gh run watch` çalıştır.
  - Beklenen: üç iş de yeşil.
  - Linux bir sistem kütüphanesi eksik diye düşerse, linker hatasında adı geçen `-dev` paketini apt satırına ekle ve tekrar çalıştır.
- [ ] **Step 3: Commit**
```bash
git add .github/workflows/ci.yml && git commit -m "ci: build and test on windows, macos and ubuntu"
```

---

### Task 4: Core temeli: zaman, platform trait'i, test sahteleri, veritabanı

**Files:**
- Create: `crates/core/src/time.rs`, `crates/core/src/platform.rs`, `crates/core/src/testing.rs`, `crates/core/src/db.rs`
- Modify: `crates/core/src/lib.rs` (modüller; `testing` → `#[cfg(any(test, feature = "testing"))]`)

**Interfaces:**
- Produces:
```rust
// time.rs
pub type Millis = i64; // UTC epoch milliseconds
pub trait Clock: Send + Sync { fn now_ms(&self) -> Millis; }
pub struct SystemClock;                       // impl Clock
pub fn format_clock(ms: Millis) -> String;    // "H:MM:SS", e.g. 5_077_000 -> "1:24:37", 0 -> "0:00:00"

// platform.rs
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ForegroundApp { pub app_key: String, pub display_name: String, pub title: String, pub exe_path: Option<String> }
pub trait Platform: Send {
    fn tracking_supported(&self) -> bool;
    fn foreground(&mut self) -> Option<ForegroundApp>;
    fn idle_ms(&mut self) -> Option<Millis>;
    fn screen_locked(&mut self) -> Option<bool>;
    fn app_icon(&mut self, app_key: &str) -> Option<String>; // PNG data URL
}

// testing.rs
#[derive(Clone)] pub struct FakeClock(/* Arc<AtomicI64> */);
impl FakeClock { pub fn new(start: Millis) -> Self; pub fn set(&self, ms: Millis); pub fn advance(&self, ms: Millis); }
#[derive(Default)] pub struct FakeState { pub fg: Option<ForegroundApp>, pub idle_ms: Option<Millis>, pub locked: Option<bool>,
    pub supported: bool, pub icons: HashMap<String, String>, pub icon_requests: Vec<String> }
pub struct FakePlatform(/* Arc<Mutex<FakeState>> */);
impl FakePlatform { pub fn new() -> (FakePlatform, Arc<Mutex<FakeState>>); } // supported = true
pub fn app(key: &str, name: &str, title: &str) -> ForegroundApp;

// db.rs
pub struct Db { /* rusqlite::Connection */ }
impl Db {
    pub fn open(path: &Path) -> anyhow::Result<Db>;     // WAL, foreign_keys=ON, synchronous=NORMAL, migrations
    pub fn open_in_memory() -> anyhow::Result<Db>;
    pub fn conn(&self) -> &rusqlite::Connection;
    pub fn get_setting(&self, key: &str) -> anyhow::Result<Option<String>>;
    pub fn set_setting(&self, key: &str, value: &str) -> anyhow::Result<()>;
}
```
- Migration 1 (`rusqlite_migration::M::up`), aynen:
```sql
CREATE TABLE apps (app_key TEXT PRIMARY KEY, display_name TEXT NOT NULL, exe_path TEXT, icon TEXT, updated_ms INTEGER NOT NULL);
CREATE TABLE window_spans (id INTEGER PRIMARY KEY, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
  app_key TEXT NOT NULL REFERENCES apps(app_key), title TEXT NOT NULL);
CREATE INDEX window_spans_start ON window_spans(start_ms);
CREATE TABLE idle_spans (id INTEGER PRIMARY KEY, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('idle','locked')));
CREATE INDEX idle_spans_start ON idle_spans(start_ms);
CREATE TABLE timer_sessions (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER);
CREATE TABLE timer_slices (id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES timer_sessions(id),
  start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL);
CREATE INDEX timer_slices_session ON timer_slices(session_id);
CREATE TABLE daily_notes (day TEXT PRIMARY KEY, text TEXT NOT NULL, updated_ms INTEGER NOT NULL);
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

- [ ] **Step 1: Failing testleri yaz** (`db.rs` ve `time.rs` içinde):
```rust
#[test] fn migrations_create_all_tables() {
    let db = Db::open_in_memory().unwrap();
    for t in ["apps","window_spans","idle_spans","timer_sessions","timer_slices","daily_notes","app_settings"] {
        let n: i64 = db.conn().query_row(
            "SELECT count(*) FROM sqlite_master WHERE type='table' AND name=?1", [t], |r| r.get(0)).unwrap();
        assert_eq!(n, 1, "{t}");
    }
}
#[test] fn settings_round_trip() {
    let db = Db::open_in_memory().unwrap();
    db.set_setting("close_notice_seen", "1").unwrap();
    assert_eq!(db.get_setting("close_notice_seen").unwrap().as_deref(), Some("1"));
    assert_eq!(db.get_setting("missing").unwrap(), None);
}
#[test] fn file_db_uses_wal() {
    let dir = tempfile::tempdir().unwrap();
    let db = Db::open(&dir.path().join("t.db")).unwrap();
    let mode: String = db.conn().query_row("PRAGMA journal_mode", [], |r| r.get(0)).unwrap();
    assert_eq!(mode, "wal");
}
#[test] fn format_clock_pads_minutes_and_seconds() {
    assert_eq!(format_clock(0), "0:00:00");
    assert_eq!(format_clock(5_077_000), "1:24:37");
    assert_eq!(format_clock(36_000_000), "10:00:00");
}
```
- [ ] **Step 2:** `cargo test -p studytracker-core` → FAIL (derleme hatası: tipler yok).
- [ ] **Step 3: Uygula.** `time.rs`, `platform.rs`, `testing.rs`, `db.rs` yukarıdaki imzalarla. `FakePlatform::app_icon` istenen anahtarı `icon_requests`'e ekler ve `icons`'tan döner.
- [ ] **Step 4:** `cargo test -p studytracker-core` → PASS.
- [ ] **Step 5: Commit**: `feat(core): time, platform trait, fakes and SQLite schema v1`.

---

### Task 5: Pasif takipçi (aralıklar, boşta, kilit, boşluklar)

**Files:**
- Create: `crates/core/src/tracker.rs`

**Interfaces:**
- Consumes: Task 4 (`Db`, `ForegroundApp`, `Millis`).
- Produces:
```rust
pub const MAX_GAP_MS: Millis = 5_000;
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)] #[serde(rename_all = "lowercase")]
pub enum AwayReason { Idle, Locked }
pub struct Sample { pub now: Millis, pub fg: Option<ForegroundApp>, pub idle_ms: Option<Millis>, pub locked: Option<bool> }
pub struct Tracker { /* private */ }
impl Tracker {
    pub fn new(idle_threshold_ms: Millis) -> Self;
    pub fn step(&mut self, db: &Db, s: &Sample) -> anyhow::Result<Option<AwayReason>>; // None = active
    pub fn finish(&mut self, db: &Db, now: Millis) -> anyhow::Result<()>;              // close open spans at `now`
}
```

**Algoritma** (`step`, her tick'te):
1. **Boşluk:** Önceki tick varsa ve `now - last_tick > MAX_GAP_MS` ya da `now < last_tick` ise açık pencere ve boşta aralıklarını `last_tick` anında kapat. Sonra *devam noktasını* sıfırla:
   - `resume_ms = now`;
   - `floor_id = (SELECT IFNULL(MAX(id),0)+1 FROM window_spans)`.

   İlk tick de bir devam noktasıdır.
2. **Uzakta mı:**
   - `locked == Some(true)` → `Locked`;
   - değilse `idle_ms >= threshold` → `Idle`;
   - değilse aktif.
   - `since = max(now - idle_ms.unwrap_or(0), resume_ms)`.
3. **Uzaktaysa:**
   - Açık boşta aralığı yoksa geriye dönük kes:
     - `UPDATE window_spans SET end_ms=?since WHERE id>=?floor AND start_ms<?since AND end_ms>?since`;
     - `DELETE FROM window_spans WHERE id>=?floor AND start_ms>=?since`;
     - açık pencere aralığını bırak;
     - `idle_spans(reason, since, now)` ekle.
   - Açık boşta aralığı varsa: aynı sebepse `end_ms=now`; sebep değiştiyse eskisini `now`'da kapat, yenisini `now`'dan aç.
4. **Aktifse:**
   - Açık boşta aralığını `now`'da kapat.
   - `fg` aynı uygulama ve başlıksa açık aralığın `end_ms=now` olur.
   - Farklıysa eskisini `now`'da kapatıp yenisini `(now, now)` olarak aç, `apps` satırını upsert et.
   - `fg == None` ise açık aralığı `now`'da kapat.
5. `last_tick = now`.

Her tick'te en fazla birkaç satır güncellenir. Diske tick başına yazılır; çökmede en fazla 1 sn kaybolur.

- [ ] **Step 1: Failing testleri yaz.** Test yardımcıları:
  - `s(now, fg, idle)` → `locked: Some(false)`;
  - `code(title)` → `app("Code.exe","Visual Studio Code",title)`;
  - `spans(&db)` → `(app_key,start,end)` başlangıca göre;
  - `idles(&db)` → `(reason,start,end)`.

  Varsayılan eşik 300_000.
```rust
#[test] fn same_app_and_title_extends_one_span()        // ticks 0,1000,2000 code("a.rs") → [("Code.exe",0,2000)]
#[test] fn title_change_starts_new_span()               // a.rs @0,1000; b.rs @2000 → [(..,0,2000),(..,2000,2000)]
#[test] fn app_switch_closes_previous_span_at_switch_time() // Code @0..2000, chrome @3000 → [("Code.exe",0,3000),("chrome.exe",3000,3000)]
#[test] fn idle_is_removed_back_to_last_input() {
    // ticks every 1000 from 0 to 600_000, Code in front, idle = max(0, t - 300_000)
    // → spans == [("Code.exe",0,300_000)], idles == [("idle",300_000,600_000)]
}
#[test] fn input_after_idle_closes_idle_and_resumes()  // continue above; @601_000 idle=0 → idle end 601_000, new Code span from 601_000
#[test] fn window_opened_during_idle_window_is_removed() {
    // Code @0..200_000 step 1000 with idle = max(0, t-100_000); "Teams.exe" in front from 200_000 (no input);
    // at 400_000 idle = 300_000 → spans == [("Code.exe",0,100_000)], idles == [("idle",100_000,400_000)]
}
#[test] fn lock_stops_tracking_immediately()           // Code @0..10_000; @11_000 locked=Some(true), idle=1_000 → spans [("Code.exe",0,10_000)], idles [("locked",10_000,11_000)]
#[test] fn sleep_gap_is_not_counted()                  // Code @0..5000; next @3_605_000 → [("Code.exe",0,5000),("Code.exe",3_605_000,3_605_000)]
#[test] fn clock_going_backwards_starts_fresh_without_negative_spans() // @10_000,11_000 then @5_000 → first span (10_000,11_000) unchanged; all rows end>=start
#[test] fn no_foreground_window_closes_span()          // Code @0..2000; None @3000,4000; Code @5000 → [("Code.exe",0,3000),("Code.exe",5000,5000)]
#[test] fn idle_reported_at_startup_is_clamped_to_first_tick() // first tick @1_000_000 idle=3_600_000 → spans empty, idles [("idle",1_000_000,1_000_000)]
#[test] fn idle_after_wake_does_not_reach_before_resume() // Code @0..5000; @3_605_000 idle=3_600_000 → spans [("Code.exe",0,5000)], idles [("idle",3_605_000,3_605_000)]
#[test] fn unicode_titles_round_trip()                 // title "Ödev — ğüşıöç 📚" stored and read back equal
#[test] fn apps_row_keeps_display_name()               // apps has ("Code.exe","Visual Studio Code")
#[test] fn finish_closes_open_span_at_now()            // Code @0,1000; finish(1500) → [("Code.exe",0,1500)]
```
- [ ] **Step 2:** `cargo test -p studytracker-core tracker` → FAIL.
- [ ] **Step 3: Uygula.** `Tracker` yukarıdaki algoritmayla, SQL `tracker.rs` içinde. Saat geri sıçrayınca çakışan aralıklar oluşabilir; şu yorumu ekle: `// shortcut: a backwards clock jump can overlap old spans; revisit if users report double counting`.
- [ ] **Step 4:** `cargo test -p studytracker-core tracker` → PASS.
- [ ] **Step 5: Commit**: `feat(core): passive tracker with retroactive idle, lock and gap handling`.

---

### Task 6: Serbest kronometre

**Files:**
- Create: `crates/core/src/timer.rs`

**Interfaces:**
- Consumes: `Db`, `Millis`, `MAX_GAP_MS` (Task 5).
- Produces:
```rust
pub struct FreeTimer { /* private */ }
impl FreeTimer {
    pub fn new() -> Self;
    pub fn start(&mut self, db: &Db, now: Millis) -> anyhow::Result<()>;  // opens session (kind 'free') if none, opens slice
    pub fn pause(&mut self, db: &Db, now: Millis) -> anyhow::Result<()>;  // closes slice at now
    pub fn reset(&mut self, db: &Db, now: Millis) -> anyhow::Result<()>;  // pause + close session at now + zero
    pub fn tick(&mut self, db: &Db, now: Millis) -> anyhow::Result<()>;   // extends slice; gap/backwards → close slice at last tick, open new at now
    pub fn is_running(&self) -> bool;
    pub fn elapsed_ms(&self) -> Millis;                // closed slices + open slice
    pub fn session_started_ms(&self) -> Option<Millis>;
}
pub fn recover_dangling_sessions(db: &Db) -> anyhow::Result<()>; // end_ms NULL → MAX(slice end) or start_ms
```

- [ ] **Step 1: Failing testleri yaz.** Yardımcılar: `sessions(&db)` → `(start, end)`, `slices(&db)` → `(start, end)`.
```rust
#[test] fn counts_wall_time_while_running()            // start@0; tick 1000..=5000 → elapsed 5000
#[test] fn pause_stops_counting_and_start_continues_same_session()
    // start@0, tick@3000, pause@3000, tick@10_000, start@10_000, tick@12_000 → elapsed 5000; 1 session; 2 slices
#[test] fn reset_saves_session_and_zeroes()            // start@0, tick@4000, reset@4000 → elapsed 0, !running, sessions [(0,Some(4000))], slices sum 4000
#[test] fn sleep_gap_is_skipped_but_timer_keeps_running() // start@0, tick 1000,2000, tick@3_602_000 → elapsed 2000 & running; tick@3_603_000 → 3000
#[test] fn backwards_clock_is_treated_as_gap()         // start@10_000, tick@11_000, tick@9_000 → 1000; tick@10_000 → 2000
#[test] fn dangling_session_is_closed_on_recovery()    // insert session(start 0, end NULL) + slice(0,7000); recover → sessions [(0,Some(7000))]
```
- [ ] **Step 2:** `cargo test -p studytracker-core timer` → FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** `cargo test -p studytracker-core timer` → PASS.
- [ ] **Step 5: Commit**: `feat(core): free timer with sessions, slices and crash recovery`.

---

### Task 7: Engine + sorgular + notlar

**Files:**
- Create: `crates/core/src/engine.rs`, `crates/core/src/queries.rs`, `crates/core/src/notes.rs`

**Interfaces:**
- Consumes: Task 4–6.
- Produces:
```rust
// engine.rs
pub struct EngineConfig { pub idle_threshold_ms: Millis }   // Default: 300_000
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)] #[serde(rename_all = "lowercase")]
pub enum TimerKind { Free }                                  // Plan 2 adds Focus
#[derive(Clone, Debug, serde::Serialize)] #[serde(rename_all = "camelCase")]
pub struct TimerView { pub kind: TimerKind, pub running: bool, pub elapsed_ms: Millis, pub session_started_ms: Option<Millis> }
#[derive(Clone, Debug, serde::Serialize)] #[serde(rename_all = "camelCase")]
pub struct AppRef { pub app_key: String, pub display_name: String }
#[derive(Clone, Debug, serde::Serialize)] #[serde(rename_all = "camelCase")]
pub struct Snapshot { pub timer: TimerView, pub foreground: Option<AppRef>, pub away: Option<AwayReason>,
                      pub tracking_supported: bool, pub now_ms: Millis }
pub struct Engine { /* db, platform, clock, tracker, timer, attempted_icons: HashSet<String>, last snapshot */ }
impl Engine {
    pub fn new(db: Db, platform: Box<dyn Platform>, clock: Arc<dyn Clock>, config: EngineConfig) -> anyhow::Result<Engine>; // runs recover_dangling_sessions
    pub fn tick(&mut self) -> anyhow::Result<Snapshot>;
    pub fn start(&mut self) -> anyhow::Result<Snapshot>;
    pub fn pause(&mut self) -> anyhow::Result<Snapshot>;
    pub fn toggle(&mut self) -> anyhow::Result<Snapshot>;
    pub fn reset(&mut self) -> anyhow::Result<Snapshot>;
    pub fn snapshot(&self) -> Snapshot;
    pub fn shutdown(&mut self) -> anyhow::Result<()>;        // timer.reset + tracker.finish; idempotent
    pub fn db(&self) -> &Db;
}
// queries.rs
#[derive(Debug, PartialEq, serde::Serialize)] #[serde(rename_all = "camelCase")]
pub struct DaySummary { pub active_ms: Millis, pub idle_ms: Millis }
#[derive(Debug, PartialEq, serde::Serialize)] #[serde(rename_all = "camelCase")]
pub struct AppUsage { pub app_key: String, pub display_name: String, pub icon: Option<String>, pub ms: Millis }
pub fn day_summary(db: &Db, from_ms: Millis, to_ms: Millis) -> anyhow::Result<DaySummary>;  // spans clipped to [from,to)
pub fn top_apps(db: &Db, from_ms: Millis, to_ms: Millis, limit: u32) -> anyhow::Result<Vec<AppUsage>>;
// notes.rs
pub fn get_note(db: &Db, day: &str) -> anyhow::Result<String>;                 // "" if none
pub fn set_note(db: &Db, day: &str, text: &str, now: Millis) -> anyhow::Result<()>; // empty/whitespace → delete row
```
- `tick` sırası:
  1. `now = clock.now_ms()`;
  2. `tracking_supported` ise platformdan örnek al ve `tracker.step` çalıştır;
  3. yeni bir `app_key` için ikon bu çalıştırmada henüz denenmemişse `platform.app_icon` çağır ve `apps.icon` alanına yaz (bir kez dene, `None` dönse de tekrar deneme);
  4. `timer.tick`;
  5. snapshot'ı döndür.
- Tracker'ın sonucu Serbest'e **hiç** iletilmez.

- [ ] **Step 1: Failing testleri yaz.** Yardımcı: `engine() -> (Engine, FakeClock, Arc<Mutex<FakeState>>)`, in-memory db ve eşik 300_000 ile.
```rust
#[test] fn snapshot_reflects_timer_and_foreground()     // fg=Code; start; 3 ticks of +1000 → running, elapsed 3000, foreground.app_key "Code.exe"
#[test] fn free_timer_ignores_idle_and_lock()           // start; ticks to 400_000 with idle growing past threshold, then locked=true → elapsed == ticks' wall time; away == Some(Locked)
#[test] fn icon_is_requested_once_per_new_app()         // Code over 3 ticks, icons["Code.exe"]="data:image/png;base64,AA" → icon_requests == ["Code.exe"]; apps.icon stored
#[test] fn unsupported_platform_skips_tracking()        // supported=false; start; ticks → no window_spans; snapshot.tracking_supported false; elapsed grows
#[test] fn toggle_starts_then_pauses()
#[test] fn shutdown_saves_running_session_and_closes_spans() // start; tick; shutdown → session end set; no open timer; idempotent second call Ok
#[test] fn day_summary_clips_to_range()                 // span Code (0,7_200_000); idle (7_200_000,9_000_000); range (3_600_000,8_000_000) → active 3_600_000, idle 800_000
#[test] fn top_apps_orders_by_time_and_limits()         // Code 3h, chrome 1h, Claude 2h; limit 2 → [Code, Claude] with display names and icons
#[test] fn note_round_trip_and_empty_deletes()          // set "x" → get "x"; set "  " → get "" and row gone
```
- [ ] **Step 2:** `cargo test -p studytracker-core` → yeni testler FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** `cargo test -p studytracker-core` → tümü PASS. `cargo clippy -p studytracker-core --all-targets -- -D warnings` temiz.
- [ ] **Step 5: Commit**: `feat(core): engine orchestration, snapshot, day queries and notes`.

---

### Task 8: Platform crate'i (x-win, user-idle, Windows kilidi)

**Files:**
- Create: `crates/platform/src/lib.rs`, `crates/platform/src/native.rs`, `crates/platform/src/windows_lock.rs`, `crates/platform/examples/probe.rs`

**Interfaces:**
- Consumes: `studytracker_core::platform::{Platform, ForegroundApp}`, `Millis`.
- Produces:
```rust
pub fn native() -> Box<dyn Platform>;
pub(crate) fn to_foreground(path: &str, exec_name: &str, name: &str, title: &str) -> Option<ForegroundApp>; // pure mapping
```

**Eşleme kuralları** (v1 içe aktarımı Plan 4'te buna dayanır):
- `app_key`: `path`'in dosya adı (ör. `Code.exe`). `path` boşsa `exec_name`. İkisi de boşsa `None`.
- `display_name`: `name` boş değilse o, değilse uzantısız `app_key`.
- `title` olduğu gibi alınır.
- `exe_path`: `path` boş değilse `Some(path)`.

**`NativePlatform` davranışı:**
- `foreground()`: `x_win::get_active_window()`. Hata olursa `None`. Son `WindowInfo` `app_key` başına bir `HashMap`'te tutulur, böylece `app_icon` sonradan `x_win::get_window_icon(&info)` çağırabilir. Alan adları x-win 5.x belgelerine göre: `info.path`, `info.exec_name`, `info.name`, `title`. Farklıysa kurallar korunarak uyarlanır.
- `idle_ms()`: `user_idle::UserIdle::get_time()` sonucunu ms'ye çevirir. Hata olursa `None`.
- `screen_locked()`:
  - Windows'ta `windows_lock::is_locked()` kullanılır: `WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTSSessionInfoEx)` → `WTSINFOEXW` Level 1 → `SessionFlags == WTS_SESSIONSTATE_LOCK`, sonra `WTSFreeMemory`. `unsafe` sadece bu dosyada; herhangi bir hata `None`.
  - Diğer sistemlerde `None`. Şu yorumu ekle: `// shortcut: macOS/Linux lock detection lands in plan 4; idle detection still removes the time retroactively`.
- `tracking_supported()`: Linux'ta `XDG_SESSION_TYPE == "wayland"` ise `false`, diğer her durumda `true`. Şu yorumu ekle: `// shortcut: Wayland unsupported until plan 4 (x-win GNOME extension)`.

- [ ] **Step 1: Failing testleri yaz** (`native.rs`):
```rust
#[test] fn key_is_exe_file_name() {
    let a = to_foreground(r"C:\Program Files\Microsoft VS Code\Code.exe", "Code", "Visual Studio Code", "main.rs").unwrap();
    assert_eq!((a.app_key.as_str(), a.display_name.as_str()), ("Code.exe", "Visual Studio Code"));
}
#[test] fn falls_back_to_exec_name_and_key_as_name() {
    let a = to_foreground("", "firefox", "", "x").unwrap();
    assert_eq!((a.app_key.as_str(), a.display_name.as_str()), ("firefox", "firefox"));
}
#[test] fn display_name_strips_exe_extension() { assert_eq!(to_foreground(r"C:\x\steam.exe", "", "", "").unwrap().display_name, "steam"); }
#[test] fn nothing_known_is_none() { assert!(to_foreground("", "", "", "t").is_none()); }
```
- [ ] **Step 2:** `cargo test -p studytracker-platform` → FAIL.
- [ ] **Step 3: Uygula.** `to_foreground`, `NativePlatform`, `windows_lock.rs` (`#[cfg(windows)]`). `examples/probe.rs` 10 saniye boyunca her saniye `app_key | display_name | title | idle_ms | locked` yazar.
- [ ] **Step 4:** `cargo test -p studytracker-platform` → PASS.
- [ ] **Step 5: Windows'ta elle doğrula.**
  - `cargo run -p studytracker-platform --example probe` sırasında VS Code ve Chrome arasında geç → doğru `app_key`/ad/başlık görünmeli.
  - Fareye dokunma → `idle_ms` artmalı.
  - Win+L ile kilitleyip aç → kilitliyken `locked=Some(true)` satırları görünmeli.
  - Çıktıyı görev raporuna yapıştır.
- [ ] **Step 6: Commit**: `feat(platform): native foreground/idle via x-win and user-idle, Windows lock state`.

---

### Task 9: Tauri kabuğu: engine thread'i, komutlar, tray, tek örnek, kapatma akışı

**Files:**
- Modify: `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `src-tauri/Cargo.toml`
- Create: `src-tauri/src/commands.rs`, `src-tauri/src/tray.rs`

**Interfaces:**
- Consumes: `Engine`, `Snapshot`, `queries::*`, `notes::*` (Task 7), `studytracker_platform::native()` (Task 8), `format_clock` (Task 4).
- Produces (arayüzün kullanacağı IPC; argümanlar JS'te camelCase):

| Komut | Argümanlar | Döner |
|---|---|---|
| `get_snapshot` | – | `Snapshot` |
| `timer_start` / `timer_pause` / `timer_toggle` / `timer_reset` | – | `Snapshot` |
| `day_summary` | `fromMs, toMs` | `DaySummary` |
| `top_apps` | `fromMs, toMs, limit` | `AppUsage[]` |
| `get_note` | `day` | `string` |
| `set_note` | `day, text` | `null` |
| `hide_to_tray` | – | `null` (`close_notice_seen=1` yazar, pencereyi gizler) |
| `set_locale` | `lang` | `null` (tray metinlerini yeniler) |
| `os_name` | – | `"windows"` \| `"macos"` \| `"linux"` |

  Olaylar:
  - `engine:snapshot` (payload `Snapshot`): her tick'te ve her komuttan sonra.
  - `app:close-notice` (payload yok).

  Komut hataları `String`'e çevrilir.
- `tray.rs`:
```rust
pub struct TrayStrings { pub show: String, pub hide: String, pub start: String, pub pause: String, pub quit: String }
impl TrayStrings { pub fn for_lang(lang: &str) -> TrayStrings; } // include_str!("../../src/locales/{tr,en}.json"), keys tray.*; unknown → en
pub fn tooltip(snap: &Snapshot) -> String;                         // "StudyTracker · " + format_clock(elapsed)
```

**Kurulum** (`run()`):
1. Önce `tauri_plugin_single_instance::init`. Geri çağırmada `main` penceresi gösterilir, küçültülmüşse açılır, odak verilir.
2. `setup` içinde:
   - `app_data_dir`'i oluştur ve `Db::open(dir.join("studytracker.db"))` çalıştır;
   - eşiği `app_settings.idle_threshold_minutes` ayarından oku (yoksa 5);
   - `Engine::new(db, native(), Arc::new(SystemClock), cfg)`;
   - `Arc<Mutex<Engine>>` olarak `manage` et;
   - tray'i kur;
   - engine thread'ini başlat.
3. **Engine thread'i:** sonsuz döngü. Kilit → `tick()` → `emit("engine:snapshot")` → tray tooltip'i ve Başlat/Duraklat etiketini sadece değişince güncelle → bir sonraki tam saniyeye kadar uyu. Hata olursa `eprintln!` ve döngü devam eder. Şu yorumu ekle: `// shortcut: stderr logging until the log plugin in plan 4`.
4. **Pencere kapatma isteği:**
   - `api.prevent_close()`;
   - `close_notice_seen == "1"` ise gizle;
   - değilse `emit("app:close-notice")`.
5. **Tray menüsü:** Göster/Gizle (görünürlüğe göre etiket), Başlat/Duraklat (`timer_toggle`), ayraç, Çıkış (`app.exit(0)`). Sol tık pencereyi gösterir.
6. **`RunEvent::Exit`:** `engine.shutdown()`.
7. **Capabilities:**
   - `core:default`
   - `core:window:allow-start-dragging`
   - `core:window:allow-minimize`
   - `core:window:allow-toggle-maximize`
   - `core:window:allow-close`
   - `core:window:allow-hide`

- [ ] **Step 1: Failing testleri yaz** (`tray.rs`):
```rust
#[test] fn tray_strings_follow_language() {
    assert_eq!(TrayStrings::for_lang("tr").quit, "Çıkış");
    assert_eq!(TrayStrings::for_lang("de").quit, "Quit");
}
#[test] fn tooltip_shows_clock() { /* Snapshot with elapsed 5_077_000 */ assert_eq!(tooltip(&snap), "StudyTracker · 1:24:37"); }
```
Not: Locale dosyaları Task 10'da yazılıyor. Bu görev önce `src/locales/tr.json` ve `en.json` dosyalarını sadece `tray.*` anahtarlarıyla oluşturur; değerler Task 10'daki tablodan.
- [ ] **Step 2:** `cargo test -p studytracker` → FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** `cargo test -p studytracker` → PASS.
- [ ] **Step 5: Elle doğrula** (`npm run tauri:dev`):
  - İkinci kez `npm run tauri:dev` (ya da exe) açılınca ilk pencere öne gelmeli.
  - Tray ipucu saniyede bir güncellenmeli.
  - Tray'den Başlat/Duraklat çalışmalı.
  - Çıkış'tan sonra `timer_sessions` tablosunda açık oturum kalmamalı. Kontrol: veritabanını DB Browser ya da `sqlite3` ile açıp `SELECT count(*) FROM timer_sessions WHERE end_ms IS NULL` → 0.
- [ ] **Step 6: Commit**: `feat(shell): engine thread, IPC commands, tray, single instance and close-to-tray`.

---

### Task 10: Arayüz temeli: i18n, biçimlendirme, engine köprüsü, kabuk (kenar çubuğu + başlık çubuğu)

**Files:**
- Create: `src/locales/tr.json`, `src/locales/en.json` (Task 9'daki `tray.*` korunur)
- Create: `src/lib/i18n.tsx`, `src/lib/time.ts`, `src/lib/engine.ts`, `src/lib/apps.ts`
- Create: `src/components/Sidebar.tsx`, `src/components/TitleBar.tsx`
- Modify: `src/App.tsx`
- Test: `src/lib/time.test.ts`, `src/lib/i18n.test.tsx`, `src/lib/apps.test.ts`, `src/components/Sidebar.test.tsx`

**Interfaces:**
- Produces:
```ts
// i18n.tsx
export type Locale = "tr" | "en";
export function detectLocale(lang: string): Locale;                 // "tr*" → "tr", else "en"
export function translate(locale: Locale, key: string, vars?: Record<string, string>): string; // missing key → key; "{name}" interpolation
export function I18nProvider(props: { children: React.ReactNode; locale?: Locale }): JSX.Element; // default detectLocale(navigator.language); calls set_locale once
export function useI18n(): { locale: Locale; t: (key: string, vars?: Record<string, string>) => string };
// time.ts
export function formatClock(ms: number): string;                    // "1:24:37"
export function formatDuration(ms: number, locale: Locale): string;  // "3sa 12dk" | "3h 12m"; whole hours "1sa"; <60s "<1dk"/"<1m"
export function formatTimeOfDay(ms: number, locale: Locale): string; // "13:12" (24h)
export function lapProgress(ms: number): number;                     // (ms % 3_600_000) / 3_600_000
export function dayRange(d: Date): { fromMs: number; toMs: number }; // local midnight → next local midnight
export function dayKey(d: Date): string;                             // "YYYY-MM-DD" local
// engine.ts — TS mirrors of Snapshot/TimerView/AppRef/DaySummary/AppUsage (camelCase) plus:
export function useSnapshot(): Snapshot | null;                      // get_snapshot once + listen("engine:snapshot")
export const engine: { start(); pause(); toggle(); reset(); daySummary(fromMs, toMs); topApps(fromMs, toMs, limit);
  getNote(day); setNote(day, text); hideToTray(); osName() };       // thin invoke wrappers
// apps.ts
export function appInitials(name: string): string;                  // "Visual Studio Code" → "VS", "Chrome" → "Ch"
export function appColor(key: string): string;                     // stable hsl() from key hash, s 55% l 45%
```
- Locale anahtarları, birebir (TR / EN):

| key | tr | en |
|---|---|---|
| nav.timer | Sayaç | Timer |
| timer.free | Serbest | Stopwatch |
| status.started | Sayıyor · başlangıç {time} | Running · started {time} |
| status.paused | Duraklatıldı | Paused |
| status.ready | Başlatmak için Boşluk | Press Space to start |
| action.start / action.pause / action.reset | Başlat / Duraklat / Sıfırla | Start / Pause / Reset |
| key.space | Boşluk | Space |
| ring.free | Oturum süresi {time} | Session time {time} |
| today.title / today.active / today.idle | Bugün / Aktif / Boşta | Today / Active / Idle |
| topApps.title / topApps.empty | En çok kullanılan / Henüz veri yok | Most used / No data yet |
| note.label | Günün notu | Today's note |
| note.placeholder | Bugün ne yaptın? Kısa bir not ekle… | What did you do today? Add a short note… |
| tracking.unsupported | Bu sistemde otomatik takip desteklenmiyor | Automatic tracking isn't supported on this system |
| closeNotice.body | StudyTracker arka planda çalışmaya devam ediyor. Tamamen kapatmak için tray menüsünden Çıkış'ı seç. | StudyTracker keeps running in the background. To quit, choose Quit from the tray menu. |
| closeNotice.ok | Tamam | OK |
| tray.show / tray.hide / tray.start / tray.pause / tray.quit | Göster / Gizle / Başlat / Duraklat / Çıkış | Show / Hide / Start / Pause / Quit |
| window.minimize / window.maximize / window.close | Küçült / Büyüt / Kapat | Minimize / Maximize / Close |
| sidebar.collapse / sidebar.expand | Menüyü daralt / Menüyü genişlet | Collapse menu / Expand menu |
| duration.h / duration.m / duration.lessThanMinute | sa / dk / <1dk | h / m / <1m |

**Kabuk:**
- `Sidebar`:
  - Genişlik açıkken 176 px, daraltılmışken 52 px. Marka satırı ve daralt düğmesi bulunur.
  - Öğeler: sadece Sayaç (aktif). Ayarlar Plan 4'te gelir.
  - Daraltma durumu `localStorage["st.sidebarCollapsed"]` içinde tutulur. `(max-width: 860px)` eşleşince kendiliğinden daralır.
- `TitleBar`:
  - `data-tauri-drag-region` taşır; sağda küçült / büyüt / kapat düğmeleri var (`aria-label`'lı).
  - `os_name() === "macos"` ise sadece sürükleme alanı olarak render edilir, düğme yok.
- `App`: `I18nProvider` > yatay flex [`Sidebar` | sütun [`TitleBar`, ekran]]. `data-testid="app-root"` korunur.

- [ ] **Step 1: Failing testleri yaz:**
```ts
test("formatClock", () => { expect(formatClock(0)).toBe("0:00:00"); expect(formatClock(5_077_000)).toBe("1:24:37"); });
test("formatDuration tr/en", () => {
  expect(formatDuration(11_520_000, "tr")).toBe("3sa 12dk"); expect(formatDuration(11_520_000, "en")).toBe("3h 12m");
  expect(formatDuration(3_600_000, "tr")).toBe("1sa"); expect(formatDuration(2_700_000, "tr")).toBe("45dk");
  expect(formatDuration(45_000, "tr")).toBe("<1dk");
});
test("lapProgress wraps every hour", () => { expect(lapProgress(5_077_000)).toBeCloseTo(1477 / 3600, 5); expect(lapProgress(3_600_000)).toBe(0); });
test("dayRange and dayKey use local midnight", () => {
  const d = new Date(2026, 11, 16, 15, 0);
  expect(dayRange(d)).toEqual({ fromMs: new Date(2026, 11, 16).getTime(), toMs: new Date(2026, 11, 17).getTime() });
  expect(dayKey(d)).toBe("2026-12-16");
});
test("detectLocale", () => { expect(detectLocale("tr-TR")).toBe("tr"); expect(detectLocale("en-US")).toBe("en"); expect(detectLocale("de-DE")).toBe("en"); });
test("translate interpolates and falls back to key", () => {
  expect(translate("tr", "status.started", { time: "13:12" })).toBe("Sayıyor · başlangıç 13:12");
  expect(translate("en", "nope.key")).toBe("nope.key");
});
test("locale files have identical keys", () => { expect(Object.keys(en).sort()).toEqual(Object.keys(tr).sort()); });
test("appInitials", () => { expect(appInitials("Visual Studio Code")).toBe("VS"); expect(appInitials("Chrome")).toBe("Ch"); });
test("sidebar collapse persists", async () => { /* click collapse → data-collapsed="true", localStorage "st.sidebarCollapsed" === "1" */ });
```
- [ ] **Step 2:** `npm test -- --run` → FAIL.
- [ ] **Step 3: Uygula.** Testlerde IPC için `@tauri-apps/api/mocks`'taki `mockIPC` kullanılır.
- [ ] **Step 4:** `npm test -- --run` ve `npm run check` → PASS.
- [ ] **Step 5: Commit**: `feat(ui): i18n, time formatting, engine bridge and app shell`.

---

### Task 11: Halka bileşeni

**Files:**
- Create: `src/components/Ring.tsx`, `src/components/ring.css`
- Test: `src/components/Ring.test.tsx`

**Interfaces:**
- Produces: `export function Ring(props: { progress: number; label: string; goalTick?: boolean; children: React.ReactNode }): JSX.Element`. `goalTick` Plan 2'de kullanılacak; bu planda sadece render edilir ve test edilir.

**Yapı** (mockup'taki gibi):
- Kutu 240×240, `role="img"`, `aria-label={label}`.
- **İz:** `.track` öğesi `radial-gradient` maskesiyle 16 px'lik bir banda çevrilir: `transparent calc(100% - 16px), #000 calc(100% - 15.5px)`.
- **Ark:** `.arc`, `conic-gradient(var(--st-g1), var(--st-g2) var(--deg), transparent var(--deg))`.
- **Başlangıç kapağı:** 16 px'lik daire, üst ortada, rengi `--st-g1`.
- **Bitiş kapağı:** Tam boy bir sarmalayıcı, `transform: rotate(var(--deg))` ile döner; içinde üst ortada 16 px'lik `--st-g2` renkli daire.
- `--deg` bir `@property` olarak tanımlanır: `syntax '<angle>'`, `inherits: false`, `initial-value: 0deg`.
- `progress === 0` iken kapaklar gizlenir (`data-empty`), aksi halde tepede bir nokta görünürdü.
- `goalTick` varsa halkanın dışında 12 yönünde 2×9 px'lik bir çizgi çıkar (`data-testid="goal-tick"`).
- **Tur animasyonu:** `progress` bir öncekinden küçükse:
  - `data-wrapping="true"` set edilir; 600 ms boyunca `transition: --deg 600ms ease` uygulanır, sonra kaldırılır.
  - `matchMedia("(prefers-reduced-motion: reduce)")` eşleşirse geçiş uygulanmaz.
- Ortadaki çocuklar 46 px, ağırlık 300, `tabular-nums`.

- [ ] **Step 1: Failing testleri yaz:**
```tsx
test("maps progress to --deg and exposes label", () => {
  render(<Ring progress={0.25} label="Oturum süresi 0:15:00">x</Ring>);
  const el = screen.getByRole("img", { name: "Oturum süresi 0:15:00" });
  expect(el.style.getPropertyValue("--deg")).toBe("90deg");
});
test("hides caps at zero", () => { render(<Ring progress={0} label="l">x</Ring>); expect(screen.getByRole("img")).toHaveAttribute("data-empty", "true"); });
test("goal tick only when asked", () => { /* without → queryByTestId("goal-tick") null; with goalTick → present */ });
test("wrap animates unless reduced motion", () => {
  const { rerender } = render(<Ring progress={0.99} label="l">x</Ring>);
  rerender(<Ring progress={0.01} label="l">x</Ring>);
  expect(screen.getByRole("img")).toHaveAttribute("data-wrapping", "true");
  // with matchMedia reduce → no data-wrapping
});
```
- [ ] **Step 2:** `npm test -- --run Ring` → FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** `npm test -- --run Ring` → PASS.
- [ ] **Step 5: Commit**: `feat(ui): progress ring with rounded caps, goal tick and lap animation`.

---

### Task 12: Sayaç ekranı (Serbest)

**Files:**
- Create: `src/screens/timer/TimerScreen.tsx`, `src/screens/timer/status.ts`, `src/screens/timer/TodayCard.tsx`, `src/screens/timer/TopAppsCard.tsx`, `src/screens/timer/NoteField.tsx`
- Create: `src/components/IconButton.tsx`, `src/components/CloseNoticeDialog.tsx`
- Modify: `src/App.tsx` (ekranı ve diyaloğu yerleştir)
- Test: `src/screens/timer/status.test.ts`, `src/screens/timer/TimerScreen.test.tsx`, `src/screens/timer/NoteField.test.tsx`, `src/screens/timer/TopAppsCard.test.tsx`

**Interfaces:**
- Consumes: Task 10 (`useSnapshot`, `engine`, `useI18n`, `formatClock`, `formatDuration`, `formatTimeOfDay`, `lapProgress`, `dayRange`, `dayKey`, `appInitials`, `appColor`), Task 11 (`Ring`).
- Produces:
```ts
export function statusText(s: Snapshot, t: (k: string, v?: Record<string, string>) => string, locale: Locale): string;
export function IconButton(p: { label: string; shortcut?: string; primary?: boolean; onClick(): void; children: React.ReactNode }): JSX.Element;
export function NoteField(p: { day: string }): JSX.Element;
```

**Düzen** (mockup 1; yukarıdan aşağıya, ortalı, gövde dolgusu `0 24px 22px`):
1. **Çip:** zamanlayıcı ikonu + `t("timer.free")`. Bu planda menü yok, ok yok.
2. **Halka:** `Ring progress={lapProgress(elapsedMs)} label={t("ring.free",{time})}`. İçinde `formatClock(elapsedMs)`.
3. **Durum satırı:** `statusText`. Çalışıyorken önünde accent nokta.
4. **Düğmeler:**
   - `IconButton` ↺ (`action.reset`, kısayol R, 44 px, `--st-soft` zemin);
   - `IconButton` birincil ▶/⏸ (`action.start`/`action.pause`, kısayol `key.space`, 56 px, accent zemin).
   - Tooltip etiket + kısayolu gösterir; fare üstündeyken ve `:focus-visible` iken görünür.
5. **İki kolonlu kartlar:**
   - `TodayCard`: Aktif / Boşta, `formatDuration`.
   - `TopAppsCard`: ilk 3 uygulama. İkon varsa `<img src=icon alt="">`, yoksa `appColor` zeminli `appInitials`. Veri yoksa `topApps.empty`.
   - İkisi de bugünün `dayRange`'ini kullanır ve 10 sn'de bir yenilenir. Bu sorgu yenilemesidir, sayaç değildir.
6. **`NoteField`:** `textarea`, `aria-label=note.label`, placeholder. İçerik büyüdükçe yüksekliği artar.

**Davranışlar:**
- `!snapshot.trackingSupported` ise çipin üstünde sessiz bir bilgi satırı: `tracking.unsupported`.
- **Klavye:**
  - Boşluk → `engine.toggle()`, R → `engine.reset()`.
  - Odak `input`, `textarea` ya da `[contenteditable]` içindeyse ya da bir değiştirici tuş basılıysa yok sayılır.
- **NoteField kayıt kuralları:**
  - Açılışta `getNote(day)`.
  - Yazınca 600 ms sonra `setNote(day, text)`; `blur`'da hemen.
  - `day` prop'u değişirse önce bekleyen metin **eski güne** kaydedilir, sonra yeni günün notu yüklenir.
  - `TimerScreen`, `day` değerini her snapshot'ta `dayKey(new Date(snapshot.nowMs))` ile hesaplar.
- **CloseNoticeDialog:**
  - `app:close-notice` olayında açılır; metin `closeNotice.body`.
  - Tek düğme `closeNotice.ok` → `engine.hideToTray()`.
  - Odak düğmeye gider; Esc de aynı işi yapar.

- [ ] **Step 1: Failing testleri yaz:**
```ts
test("statusText variants", () => {
  // running, sessionStartedMs at 13:12 local → "Sayıyor · başlangıç 13:12"
  // !running && elapsed>0 → "Duraklatıldı";  !running && elapsed==0 → "Başlatmak için Boşluk"
});
test("Space toggles, R resets, ignored while typing", async () => {
  // mockIPC records commands; keyboard " " → timer_toggle; "r" → timer_reset;
  // focus the note textarea, type " r" → no timer_* commands recorded
});
test("note saves after debounce and on blur", async () => { /* fake timers: type "abc" → no call; advance 600 → set_note {day, text:"abc"}; type "d", blur → immediate call */ });
test("day_change_flushes_pending_text_to_previous_day", async () => {
  // rerender NoteField day "2026-12-16" → type "late" → rerender day "2026-12-17" before 600ms
  // → set_note called with day "2026-12-16", text "late"; then get_note called with "2026-12-17"
});
test("top apps fall back to initials", () => { /* top_apps returns [{appKey:"Code.exe",displayName:"Visual Studio Code",icon:null,ms:7_800_000}] → "VS" and "2sa 10dk" */ });
```
- [ ] **Step 2:** `npm test -- --run` → FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** `npm test -- --run` ve `npm run check` → PASS.
- [ ] **Step 5: Commit**: `feat(ui): timer screen with ring, controls, today, most used and autosaved note`.

---

### Task 13: Uçtan uca doğrulama (Windows) ve dalın bitirilmesi

**Files:** yok (gerekirse sadece düzeltmeler)

- [ ] **Step 1: Ekran görüntüsüyle doğrula.**
  - `run` skill'iyle `npm run tauri:dev` başlat; açık ve koyu temada (Windows renk ayarı) Sayaç ekranının ekran görüntüsünü al.
  - Onaylı mockup (`docs/superpowers/specs/assets/2026-12-16-home-mockup.html`, görünüm 1) ile karşılaştır: düzen, halka kalınlığı, renk geçişi, yuvarlak uçlar, ucunda nokta olmaması, düğme biçimleri, kart ve not alanı.
  - Sapmaları düzelt.
- [ ] **Step 2: Elle davranış listesi** (sonuçları rapora yaz):
  - [ ] Pencereyi kapat → ilk sefer bilgi diyaloğu çıkar, ikinci sefer çıkmaz. Sayaç tray'de saymaya devam eder (tray ipucu artar).
  - [ ] İkinci örnek açılmaz, mevcut pencere öne gelir.
  - [ ] Serbest çalışırken 6 dk fareye dokunma → sayaç durmaz. "Bugün" kartında Boşta ~6 dk görünür; Aktif o 6 dakikayı içermez.
  - [ ] Win+L ile kilitle, 1 dk bekle, aç → Serbest saymaya devam etmiştir; Boşta'ya kilit süresi eklenmiştir.
  - [ ] Uyku (Başlat → Uyku), 2 dk sonra uyandır → Serbest uyku süresini saymamıştır ve hâlâ çalışıyordur.
  - [ ] Not yaz, tray → Çıkış, yeniden aç → not duruyor.
  - [ ] Space/R kısayolları; not alanında yazarken tetiklenmez.
  - [ ] Dil: Windows dili İngilizce olan bir kullanıcıda ya da `I18nProvider locale="en"` ile EN metinler görünür, eksik anahtar yok.
- [ ] **Step 3:** `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`, `npm run check`, `npm test -- --run` → hepsi temiz. CI'nın yeşil olduğunu `gh run list` ile kontrol et (push izni alındıysa).
- [ ] **Step 4:** superpowers:verification-before-completion, ardından superpowers:finishing-a-development-branch.

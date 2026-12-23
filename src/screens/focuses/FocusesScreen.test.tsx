import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import FocusesScreen from "./FocusesScreen";
import { stubUnlisten, teardown } from "../../test/tauri";
import type { Category, Focus, Snapshot } from "../../lib/engine";

const H = 3_600_000;
const code = { appKey: "Code.exe", displayName: "Visual Studio Code", icon: null };
const games: Category = { id: 9, parentId: null, depth: 0, preset: "games", name: null, color: "#ef4444" };
const base = { preset: null, apps: [], categories: [], goalMs: null, todayMs: 0 };
const LIST: Focus[] = [
  { ...base, id: 2, name: "Ders", mode: "allow", goalMs: 4 * H, todayMs: H, apps: [code] },
  { ...base, id: 3, name: "Oyunsuz", mode: "deny", categories: [games] },
  { ...base, id: 4, name: "Hepsi", mode: "deny" },
];
const snap = (over: Partial<Snapshot["timer"]> = {}, supported = true): Snapshot => ({
  timer: { kind: "free", running: false, counting: false, elapsedMs: 0, sessionStartedMs: null, focus: null, ...over },
  foreground: null, away: null, trackingSupported: supported, nowMs: 0, seq: 1,
});
const inDers = snap({ kind: "focus", running: true, counting: true, elapsedMs: 3.2 * H, focus: { id: 2, preset: null, name: "Ders", goalMs: 4 * H } });

let calls: { cmd: string; args: unknown }[];
let list: Focus[];
beforeEach(() => {
  calls = [];
  list = LIST;
  location.hash = "focuses";
  mockIPC((cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === "list_focuses") return list;
    if (cmd === "list_categories") return [games];
    if (cmd === "recent_apps") return [code];
    if (cmd === "save_focus") return 2;
    return null;
  }, { shouldMockEvents: true });
  stubUnlisten();
});
afterEach(() => teardown(clearMocks));

const ui = (s: Snapshot | null) => <I18nProvider locale="tr"><FocusesScreen snap={s} /></I18nProvider>;
const tile = async (name: string) => (await screen.findByRole("heading", { name })).closest("section")!;
const more = (name: string) => screen.findByRole("button", { name: `${name} için diğer işlemler` });

test("a deny tile starts its chips with Hariç; an allow tile shows no rule text", async () => {
  render(ui(snap()));
  const deny = await tile("Oyunsuz");
  expect(deny.textContent).toMatch(/Hariç.*Oyun/);
  expect((await tile("Hepsi")).textContent).toContain("Tüm uygulamalar");
  const allow = await tile("Ders");
  expect(allow.textContent).not.toMatch(/Hariç|Tüm uygulamalar/);
  expect(within(allow).getByText("Visual Studio Code")).toBeInTheDocument();
});

test("the running tile shows the badge, Sayaca git and the snapshot's time", async () => {
  render(ui(inDers));
  const t = await tile("Ders");
  expect(within(t).getByText("Çalışıyor")).toBeInTheDocument();
  expect(within(t).getByRole("button", { name: /Sayaca git/ })).toBeInTheDocument();
  expect(within(t).queryByRole("button", { name: /Başlat/ })).toBeNull();
  expect(t.textContent).toContain("3sa 12dk");
  expect(t.textContent).toContain("hedef 4sa");
  expect(within(await tile("Hepsi")).queryByText("Çalışıyor")).toBeNull();
});

test("a paused selected tile shows the snapshot's time, not the polled one", async () => {
  render(ui({ ...inDers, timer: { ...inDers.timer, running: false, counting: false } }));
  const t = await tile("Ders");
  expect(within(t).queryByText("Çalışıyor")).toBeNull();
  expect(t.textContent).toContain("3sa 12dk");
  expect(t.textContent).not.toContain("1sa");
});

test("Başlat selects with start and opens the timer", async () => {
  const user = userEvent.setup();
  location.hash = "focuses";
  render(ui(snap()));
  await user.click(within(await tile("Ders")).getByRole("button", { name: /Başlat/ }));
  expect(calls.find((c) => c.cmd === "timer_select")?.args).toEqual({ focusId: 2, start: true });
  expect(location.hash).toBe("#timer");
});

test("a failed start stays on the page", async () => {
  const user = userEvent.setup();
  mockIPC((cmd) => {
    if (cmd === "list_focuses") return list;
    if (cmd === "timer_select") throw new Error("boom");
    return null;
  }, { shouldMockEvents: true });
  render(ui(snap()));
  await user.click(within(await tile("Ders")).getByRole("button", { name: /Başlat/ }));
  expect(location.hash).toBe("#focuses");
});

test("without tracking support Başlat is disabled and the sentence shows", async () => {
  render(ui(snap({}, false)));
  expect(within(await tile("Ders")).getByRole("button", { name: /Başlat/ })).toBeDisabled();
  expect(screen.getByText("Odaklar bu sistemde sayamaz")).toBeInTheDocument();
});

test("the menu: first item focused, arrows move, Escape closes and returns focus", async () => {
  const user = userEvent.setup();
  render(ui(snap()));
  const btn = await more("Ders");
  await user.click(btn);
  expect(screen.getByRole("menu")).toBeInTheDocument();
  expect(screen.getByRole("menuitem", { name: "Düzenle" })).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("menuitem", { name: "Sil" })).toHaveFocus();
  await user.keyboard("{ArrowUp}");
  expect(screen.getByRole("menuitem", { name: "Düzenle" })).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("menu")).toBeNull();
  expect(btn).toHaveFocus();
});

test("a click outside closes the menu and focus returns to the button", async () => {
  const user = userEvent.setup();
  render(ui(snap()));
  const btn = await more("Ders");
  await user.click(btn);
  await user.click(screen.getByRole("heading", { name: "Odaklar" }));
  expect(screen.queryByRole("menu")).toBeNull();
  expect(btn).toHaveFocus();
});

test("Sil asks first, starts on Vazgeç, and deletes only after confirming", async () => {
  const user = userEvent.setup();
  render(ui(snap()));
  await user.click(await more("Ders"));
  await user.click(screen.getByRole("menuitem", { name: "Sil" }));
  const dialog = screen.getByRole("dialog", { name: "“Ders” silinsin mi?" });
  expect(within(dialog).getByText("Geçmiş süreleri kalır, odak listeden kalkar.")).toBeInTheDocument();
  expect(within(dialog).getByRole("button", { name: "Vazgeç" })).toHaveFocus();
  expect(calls.some((c) => c.cmd === "delete_focus")).toBe(false);
  await user.click(within(dialog).getByRole("button", { name: "Sil" }));
  expect(calls.find((c) => c.cmd === "delete_focus")?.args).toEqual({ id: 2 });
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Vazgeç closes the confirmation without deleting", async () => {
  const user = userEvent.setup();
  render(ui(snap()));
  await user.click(await more("Ders"));
  await user.click(screen.getByRole("menuitem", { name: "Sil" }));
  await user.click(screen.getByRole("button", { name: "Vazgeç" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(calls.some((c) => c.cmd === "delete_focus")).toBe(false);
});

test("Yeni odak opens the editor with Kaydet; saving does not select", async () => {
  const user = userEvent.setup();
  render(ui(snap()));
  await user.click(await screen.findByRole("button", { name: /Yeni odak/ }));
  const dialog = screen.getByRole("dialog");
  await user.type(within(dialog).getByRole("textbox", { name: /Ad/ }), "Okuma");
  await user.click(await within(dialog).findByRole("checkbox", { name: /Visual Studio Code/ }));
  await user.click(within(dialog).getByRole("button", { name: "Kaydet" }));
  expect(calls.some((c) => c.cmd === "save_focus")).toBe(true);
  expect(calls.some((c) => c.cmd === "timer_select")).toBe(false);
  expect(calls.filter((c) => c.cmd === "list_focuses").length).toBeGreaterThan(1);
});

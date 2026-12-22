import { render, screen, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { vi } from "vitest";
import { I18nProvider } from "../../lib/i18n";
import FocusEditor from "./FocusEditor";
import TimerScreen from "../timer/TimerScreen";
import { stubUnlisten, teardown } from "../../test/tauri";
import type { Category, Focus, Snapshot } from "../../lib/engine";

const cat = (id: number, parentId: number | null, depth: number, preset: string | null, name: string | null = null): Category =>
  ({ id, parentId, depth, preset, name, color: "#0e7490" });
const CATS = [cat(1, null, 0, "work"), cat(2, 1, 1, "programming"), cat(3, 1, 1, "documents"), cat(5, null, 0, "learning"), cat(6, null, 0, "communication")];
const APPS = [
  { appKey: "Code.exe", displayName: "Visual Studio Code", icon: null },
  { appKey: "chrome.exe", displayName: "Chrome", icon: null },
];

let calls: { cmd: string; args: Record<string, unknown> }[];
let saveFails: boolean;
beforeEach(() => {
  calls = [];
  saveFails = false;
  mockIPC((cmd, args) => {
    calls.push({ cmd, args: (args ?? {}) as Record<string, unknown> });
    if (cmd === "list_categories") return CATS;
    if (cmd === "recent_apps") return APPS;
    if (cmd === "save_focus") { if (saveFails) throw new Error("boom"); return 7; }
    if (cmd === "list_focuses") return [];
    return null;
  }, { shouldMockEvents: true });
  stubUnlisten();
});
afterEach(() => teardown(clearMocks));

const sent = (cmd: string) => calls.filter((c) => c.cmd === cmd).map((c) => c.args);

function setup(focus: Focus | null = null, saveLabel = "Kaydet") {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(<I18nProvider locale="tr"><FocusEditor focus={focus} saveLabel={saveLabel} onClose={onClose} onSaved={onSaved} /></I18nProvider>);
  return { onClose, onSaved };
}
const save = () => userEvent.click(screen.getByRole("button", { name: "Kaydet" }));
const pickApp = async (name: string) => userEvent.click(await screen.findByRole("checkbox", { name }));
const pickCat = async (name: string) => { await userEvent.click(screen.getByRole("button", { name: /Kategoriler/ })); await userEvent.click(await screen.findByRole("checkbox", { name })); };

test("creates a focus with a 2 h 30 min goal", async () => {
  const { onSaved } = setup();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await userEvent.type(screen.getByLabelText("Saat"), "2");
  await userEvent.type(screen.getByLabelText("Dakika"), "30");
  await pickApp("Visual Studio Code");
  await pickCat("Öğrenme");
  await save();
  expect(sent("save_focus")).toEqual([{ id: null, input: { name: "Ders", mode: "allow", goalMs: 9_000_000, apps: ["Code.exe"], categories: [5] } }]);
  expect(onSaved).toHaveBeenCalledWith(7);
});

test("minutes alone make the goal; empty means no goal", async () => {
  setup();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await pickApp("Chrome");
  await userEvent.type(screen.getByLabelText("Dakika"), "90");
  await save();
  expect((sent("save_focus")[0].input as { goalMs: number }).goalMs).toBe(5_400_000);
  await userEvent.clear(screen.getByLabelText("Dakika"));
  await save();
  expect((sent("save_focus")[1].input as { goalMs: number | null }).goalMs).toBeNull();
});

test("the goal fields take digits only; more than 24 h is an error", async () => {
  setup();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await pickApp("Chrome");
  await userEvent.type(screen.getByLabelText("Saat"), "2x5");
  expect(screen.getByLabelText("Saat")).toHaveValue("25");
  await save();
  expect(screen.getByRole("alert")).toHaveTextContent("Hedef en çok 24 saat olabilir.");
  expect(screen.getByLabelText("Saat")).toHaveFocus();
  expect(sent("save_focus")).toEqual([]);
});

test("an empty name, then no items, show their errors and send nothing", async () => {
  setup();
  await save();
  expect(screen.getByRole("alert")).toHaveTextContent("Bir ad yaz.");
  expect(screen.getByLabelText("Ad")).toHaveFocus();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await save();
  expect(screen.getByRole("alert")).toHaveTextContent("En az bir uygulama ya da kategori seç.");
  expect(sent("save_focus")).toEqual([]);
});

test("deny with no items is sent", async () => {
  setup();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await userEvent.click(screen.getByRole("radio", { name: "Sayılmaz" }));
  await save();
  expect(sent("save_focus")[0].input).toMatchObject({ mode: "deny", apps: [], categories: [] });
});

test("the muted line follows the Sayılır / Sayılmaz choice", async () => {
  setup();
  const group = screen.getByRole("group", { name: "Seçtiğin uygulamalar" });
  expect(within(group).getByRole("radio", { name: "Sayılır" })).toBeChecked();
  expect(within(group).getByText("Başka bir uygulama öndeyken sayaç bekler.")).toBeInTheDocument();
  await userEvent.click(within(group).getByRole("radio", { name: "Sayılmaz" }));
  expect(within(group).getByText("Bunların dışındaki her uygulama sayılır.")).toBeInTheDocument();
  expect(within(group).queryByText("Başka bir uygulama öndeyken sayaç bekler.")).toBeNull();
});

test("selecting Çalışma checks and disables its children and sends only it", async () => {
  setup();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await pickCat("Çalışma");
  for (const child of ["Programlama", "Belgeler"]) {
    expect(screen.getByRole("checkbox", { name: child })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: child })).toBeDisabled();
  }
  expect(screen.getByRole("button", { name: /Kategoriler/ })).toHaveTextContent("Kategoriler 1");
  await save();
  expect((sent("save_focus")[0].input as { categories: number[] }).categories).toEqual([1]);
});

test("search ignores case and Turkish dots, but not ö and ğ", async () => {
  setup();
  await userEvent.click(screen.getByRole("button", { name: /Kategoriler/ }));
  const box = screen.getByRole("searchbox", { name: "Kategori ara" });
  await userEvent.type(box, "ogren");
  expect(screen.queryByRole("checkbox", { name: "Öğrenme" })).toBeNull();
  expect(screen.getByText("Sonuç yok")).toBeInTheDocument();
  await userEvent.clear(box);
  await userEvent.type(box, "öğren");
  expect(screen.getByRole("checkbox", { name: "Öğrenme" })).toBeInTheDocument();
  await userEvent.clear(box);
  await userEvent.type(box, "ilet");
  expect(screen.getByRole("checkbox", { name: "İletişim" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Uygulamalar/ }));
  expect(screen.getByRole("searchbox", { name: "Uygulama ara" })).toHaveValue("");
});

const preset: Focus = { id: 1, preset: "work", name: null, mode: "allow", goalMs: null, apps: [], categories: [CATS[0]], todayMs: 0 };

test("an untouched preset name is sent as null; a changed one is sent", async () => {
  setup(preset);
  expect(screen.getByLabelText("Ad")).toHaveValue("Çalışma");
  await save();
  expect(sent("save_focus")[0]).toEqual({ id: 1, input: { name: null, mode: "allow", goalMs: null, apps: [], categories: [1] } });
  await userEvent.type(screen.getByLabelText("Ad"), "!");
  await save();
  expect((sent("save_focus")[1].input as { name: string }).name).toBe("Çalışma!");
});

test("an untouched renamed preset keeps its custom name", async () => {
  setup({ ...preset, name: "Benim" });
  expect(screen.getByLabelText("Ad")).toHaveValue("Benim");
  await save();
  expect((sent("save_focus")[0].input as { name: string }).name).toBe("Benim");
});

test("a failed request shows the message and re-enables Save", async () => {
  saveFails = true;
  const { onSaved } = setup();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await pickApp("Chrome");
  await save();
  expect(await screen.findByRole("alert")).toHaveTextContent("Kaydedilemedi, tekrar dene.");
  expect(screen.getByRole("button", { name: "Kaydet" })).toBeEnabled();
  expect(onSaved).not.toHaveBeenCalled();
});

test("Enter in the name field saves; the name takes 60 characters at most", async () => {
  setup();
  await userEvent.type(screen.getByLabelText("Ad"), "x".repeat(70));
  expect(screen.getByLabelText("Ad")).toHaveValue("x".repeat(60));
  await pickApp("Chrome");
  await userEvent.type(screen.getByLabelText("Ad"), "{Enter}");
  expect(sent("save_focus")).toHaveLength(1);
});

test("Escape closes without sending; a backdrop click does nothing", async () => {
  const { onClose } = setup();
  await userEvent.type(screen.getByLabelText("Ad"), "Ders");
  await userEvent.click(screen.getByRole("dialog"));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(sent("save_focus")).toEqual([]);
});

test("the focus's own apps come first and a custom save label is used", async () => {
  const own: Focus = { ...preset, preset: null, name: "Kod", apps: [APPS[1]], categories: [] };
  setup(own, "Kaydet ve seç");
  await screen.findByRole("checkbox", { name: "Visual Studio Code" });
  expect(screen.getAllByRole("checkbox").map((c) => c.getAttribute("value"))).toEqual(["chrome.exe", "Code.exe"]);
  expect(screen.getByRole("button", { name: "Kaydet ve seç" })).toBeInTheDocument();
});

const snap: Snapshot = {
  nowMs: Date.now(), trackingSupported: true,
  timer: { kind: "free", running: false, counting: false, elapsedMs: 0, sessionStartedMs: null, focus: null },
} as Snapshot;

test("on the home screen + Yeni odak saves, selects the new focus and ignores Space typing", async () => {
  render(<I18nProvider locale="tr"><TimerScreen snap={snap} /></I18nProvider>);
  await userEvent.click(screen.getByRole("button", { name: /Yeni odak/ }));
  const name = await screen.findByLabelText("Ad");
  await userEvent.type(name, "Ders Kod");
  await pickApp("Chrome");
  await userEvent.click(screen.getByRole("button", { name: "Kaydet ve seç" }));
  expect(sent("timer_toggle")).toEqual([]);
  await vi.waitFor(() => expect(sent("timer_select")).toEqual([{ focusId: 7, start: false }]));
  expect(screen.queryByRole("dialog")).toBeNull();
});

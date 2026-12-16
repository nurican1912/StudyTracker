import { render, waitFor } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { detectLocale, translate, I18nProvider } from "./i18n";
import en from "../locales/en.json";
import tr from "../locales/tr.json";

test("detectLocale", () => { expect(detectLocale("tr-TR")).toBe("tr"); expect(detectLocale("en-US")).toBe("en"); expect(detectLocale("de-DE")).toBe("en"); });
test("translate interpolates and falls back to key", () => {
  expect(translate("tr", "status.started", { time: "13:12" })).toBe("Sayıyor · başlangıç 13:12");
  expect(translate("en", "nope.key")).toBe("nope.key");
});
test("locale files have identical keys", () => { expect(Object.keys(en).sort()).toEqual(Object.keys(tr).sort()); });

test("I18nProvider calls set_locale once and sets html lang", async () => {
  const calls: { cmd: string; args: unknown }[] = [];
  mockIPC((cmd, args) => { calls.push({ cmd, args }); return null; });
  render(<I18nProvider locale="tr"><span /></I18nProvider>);
  await waitFor(() => expect(document.documentElement.lang).toBe("tr"));
  expect(calls.filter((c) => c.cmd === "set_locale")).toEqual([{ cmd: "set_locale", args: { lang: "tr" } }]);
  clearMocks();
});

import { detectLocale, translate } from "./i18n";
import en from "../locales/en.json";
import tr from "../locales/tr.json";

test("detectLocale", () => { expect(detectLocale("tr-TR")).toBe("tr"); expect(detectLocale("en-US")).toBe("en"); expect(detectLocale("de-DE")).toBe("en"); });
test("translate interpolates and falls back to key", () => {
  expect(translate("tr", "status.started", { time: "13:12" })).toBe("Sayıyor · başlangıç 13:12");
  expect(translate("en", "nope.key")).toBe("nope.key");
});
test("locale files have identical keys", () => { expect(Object.keys(en).sort()).toEqual(Object.keys(tr).sort()); });

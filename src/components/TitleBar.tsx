import { useEffect, useState } from "react";
import { Minus, Square, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { engine } from "../lib/engine";
import { useI18n } from "../lib/i18n";

const btn =
  "flex rounded p-1 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent";

export default function TitleBar() {
  const { t } = useI18n();
  const [os, setOs] = useState<string | null>(null);

  useEffect(() => {
    engine.osName().then(setOs).catch(() => setOs("unknown"));
  }, []);

  const controls = os !== null && os !== "macos";

  return (
    <div data-tauri-drag-region className="flex h-9 flex-none items-center justify-end gap-3.5 px-3 text-muted-fg">
      {controls && (
        <>
          <button type="button" className={btn} aria-label={t("window.minimize")} title={t("window.minimize")} onClick={() => getCurrentWindow().minimize()}>
            <Minus size={14} aria-hidden />
          </button>
          <button type="button" className={btn} aria-label={t("window.maximize")} title={t("window.maximize")} onClick={() => getCurrentWindow().toggleMaximize()}>
            <Square size={14} aria-hidden />
          </button>
          <button type="button" className={btn} aria-label={t("window.close")} title={t("window.close")} onClick={() => getCurrentWindow().close()}>
            <X size={14} aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}

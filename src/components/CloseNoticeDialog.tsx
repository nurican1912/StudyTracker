import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { engine } from "../lib/engine";
import { useI18n } from "../lib/i18n";
import { Dialog } from "./Dialog";

export default function CloseNoticeDialog() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    const unlisten = listen("app:close-notice", () => alive && setOpen(true));
    return () => { alive = false; unlisten.then((f) => f()); };
  }, []);

  useEffect(() => { if (open) ok.current?.focus(); }, [open]);

  const dismiss = () => {
    setOpen(false);
    engine.hideToTray().catch(() => {});
  };

  if (!open) return null;
  return (
    <Dialog label={t("closeNotice.body")} onClose={dismiss} className="w-[min(360px,calc(100vw-48px))] p-4">
      <p className="text-[13px] leading-relaxed text-fg">{t("closeNotice.body")}</p>
      <div className="mt-4 flex justify-end">
        <button
          ref={ok}
          type="button"
          onClick={dismiss}
          onKeyDown={(e) => { if (e.key === "Tab") e.preventDefault(); }} // the only control: Tab stays on it
          className="h-8 rounded-[7px] bg-accent px-4 text-[12.5px] font-medium text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {t("closeNotice.ok")}
        </button>
      </div>
    </Dialog>
  );
}

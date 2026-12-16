import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { engine } from "../lib/engine";
import { useI18n } from "../lib/i18n";

export default function CloseNoticeDialog() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    const unlisten = listen("app:close-notice", () => alive && setOpen(true));
    return () => { alive = false; unlisten.then((f) => f()); };
  }, []);

  const dismiss = () => {
    setOpen(false);
    engine.hideToTray().catch(() => {});
  };

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    document.body.setAttribute("data-modal-open", "");
    ok.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
      else if (e.key === "Tab") { e.preventDefault(); ok.current?.focus(); } // single control: Tab stays on it
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.removeAttribute("data-modal-open");
      prev?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-notice-body"
        aria-describedby="close-notice-body"
        className="w-[min(360px,calc(100vw-48px))] rounded-lg border border-border bg-card p-4 shadow-lg"
      >
        <p id="close-notice-body" className="text-[13px] leading-relaxed text-fg">{t("closeNotice.body")}</p>
        <div className="mt-4 flex justify-end">
          <button
            ref={ok}
            type="button"
            onClick={dismiss}
            className="h-8 rounded-[7px] bg-accent px-4 text-[12.5px] font-medium text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {t("closeNotice.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}

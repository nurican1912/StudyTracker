import { useEffect, useState } from "react";
import { PanelLeftClose, Timer } from "lucide-react";
import { useI18n } from "../lib/i18n";

const STORAGE_KEY = "st.sidebarCollapsed";
const NARROW = "(max-width: 860px)";

export default function Sidebar() {
  const { t } = useI18n();
  const stored = () => localStorage.getItem(STORAGE_KEY) === "1";
  const [collapsed, setCollapsed] = useState(() => stored() || window.matchMedia(NARROW).matches);

  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    // Entering narrow forces collapsed; leaving it restores the stored preference.
    const onChange = (e: MediaQueryListEvent) => setCollapsed(e.matches || stored());
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  };
  const label = t(collapsed ? "sidebar.expand" : "sidebar.collapse");

  return (
    <aside
      data-collapsed={collapsed}
      className={`flex flex-none flex-col gap-0.5 border-r border-border bg-side py-3 ${
        collapsed ? "w-[52px] items-center px-2" : "w-[176px] px-2"
      }`}
    >
      <div
        className={`flex items-center text-[12.5px] font-semibold ${
          collapsed ? "flex-col gap-3 pb-3.5 pt-1" : "gap-2 pb-3.5 pl-2 pr-1 pt-1"
        }`}
      >
        <i className="size-4 flex-none rounded bg-accent" aria-hidden />
        {!collapsed && <span>StudyTracker</span>}
        <button
          type="button"
          onClick={toggle}
          aria-label={label}
          title={label}
          className={`flex rounded p-0.5 text-muted-fg hover:text-fg focus-visible:outline-2 focus-visible:outline-accent ${
            collapsed ? "" : "ml-auto"
          }`}
        >
          <PanelLeftClose size={16} className={collapsed ? "-scale-x-100" : ""} aria-hidden />
        </button>
      </div>
      <a
        href="#timer"
        aria-current="page"
        title={t("nav.timer")}
        className={`flex items-center gap-2.5 whitespace-nowrap rounded-md bg-soft text-[12.5px] font-medium text-fg focus-visible:outline-2 focus-visible:outline-accent ${
          collapsed ? "p-2" : "px-[9px] py-[7px]"
        }`}
      >
        <Timer size={16} aria-hidden />
        {!collapsed && <span>{t("nav.timer")}</span>}
      </a>
    </aside>
  );
}

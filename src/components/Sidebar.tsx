import { useEffect, useState } from "react";
import { PanelLeftClose, Target, Timer } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { formatClock } from "../lib/time";
import type { TimerView } from "../lib/engine";
import type { Route } from "../lib/route";
import Logo from "./Logo";

const STORAGE_KEY = "st.sidebarCollapsed";
const NARROW = "(max-width: 860px)";

const NAV = [
  { route: "timer", icon: Timer, label: "nav.timer" },
  { route: "focuses", icon: Target, label: "nav.focuses" },
] as const;

export default function Sidebar({ route, timer }: { route: Route; timer: TimerView | null }) {
  const { t } = useI18n();
  const [pref, setPref] = useState(() => localStorage.getItem(STORAGE_KEY) === "1");
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);

  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const onChange = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Narrow windows stay collapsed (no toggle); the stored preference applies again when wide.
  const collapsed = narrow || pref;
  const toggle = () => {
    const next = !pref;
    setPref(next);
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
        <Logo />
        {!collapsed && <span>StudyTracker</span>}
        {!narrow && (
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
        )}
      </div>
      {NAV.map(({ route: to, icon: Icon, label }) => {
        const active = to === route;
        const live = to === "timer" && !active && timer?.running ? formatClock(timer.elapsedMs) : null;
        const name = t(label);
        return (
          <a
            key={to}
            href={`#${to}`}
            aria-current={active ? "page" : undefined}
            title={live ? `${name} · ${live}` : name}
            className={`relative flex items-center gap-2.5 whitespace-nowrap rounded-md text-[12.5px] font-medium focus-visible:outline-2 focus-visible:outline-accent ${
              active ? "bg-soft text-fg" : "text-muted-fg hover:text-fg"
            } ${collapsed ? "p-2" : "px-[9px] py-[7px]"}`}
          >
            <Icon size={16} aria-hidden />
            {!collapsed && <span>{name}</span>}
            {live && !collapsed && <span className="ml-auto text-[11.5px] tabular-nums text-muted-fg">{live}</span>}
            {live && collapsed && (
              <span data-testid="live-dot" aria-hidden className="absolute right-1 top-1 size-[7px] rounded-full bg-accent" />
            )}
          </a>
        );
      })}
    </aside>
  );
}

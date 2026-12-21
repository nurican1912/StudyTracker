import type { ReactNode } from "react";

export function IconButton({ label, shortcut, shortcutLabel = shortcut, primary, onClick, children }: {
  label: string;
  /** aria-keyshortcuts value, never localized ("Space", "R"). */
  shortcut?: string;
  /** Visible tooltip text for the key; defaults to `shortcut`. */
  shortcutLabel?: string;
  primary?: boolean;
  onClick(): void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      onClick={onClick}
      className={`group relative grid size-[52px] place-items-center rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        primary ? "bg-accent text-on-accent" : "bg-soft text-fg"
      }`}
    >
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[5px] bg-fg px-2 py-1 text-[11px] font-medium text-bg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
        {shortcutLabel && <kbd className="ml-1.5 font-[inherit] opacity-65">{shortcutLabel}</kbd>}
      </span>
    </button>
  );
}

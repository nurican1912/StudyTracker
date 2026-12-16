import type { ReactNode } from "react";

export function IconButton({ label, shortcut, primary, onClick, children }: {
  label: string;
  shortcut?: string;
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
      className={`group relative grid place-items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        primary ? "size-14 rounded-[14px] bg-accent text-on-accent" : "size-11 rounded-xl bg-soft text-fg"
      }`}
    >
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[5px] bg-fg px-2 py-1 text-[11px] font-medium text-bg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
        {shortcut && <kbd className="ml-1.5 font-[inherit] opacity-65">{shortcut}</kbd>}
      </span>
    </button>
  );
}

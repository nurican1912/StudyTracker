import { useEffect, useRef, type ReactNode } from "react";

/** Modal shell on the native <dialog>. Escape asks to close; a backdrop click does nothing, so no input is lost. */
export function Dialog({ label, onClose, className = "", children }: {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={`m-auto overflow-hidden rounded-lg border border-border bg-card p-0 text-fg shadow-lg backdrop:bg-black/40 ${className}`}
    >
      {children}
    </dialog>
  );
}

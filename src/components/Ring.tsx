import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import "./ring.css";

const WRAP_MS = 600;

export function Ring({ progress, label, goalTick, children }: {
  progress: number;
  label: string;
  goalTick?: boolean;
  children: ReactNode;
}) {
  const p = Math.min(1, Math.max(0, progress));
  // Derived during render so data-wrapping lands in the same commit as the new --deg
  // (a CSS transition uses the after-change style). prev is part of the state for that reason.
  const [s, setS] = useState({ prev: p, wrapping: false });
  if (p !== s.prev) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // an increase ends the wrap at once, so normal progress is never eased
    setS({ prev: p, wrapping: p < s.prev && !reduced });
  }

  useEffect(() => {
    if (!s.wrapping) return;
    // animation window only, not time counting
    const t = window.setTimeout(() => setS((x) => ({ ...x, wrapping: false })), WRAP_MS);
    return () => window.clearTimeout(t);
  }, [s]);
  const wrapping = s.wrapping;

  return (
    <div
      role="img"
      aria-label={label}
      className="st-ring"
      data-empty={p === 0 ? "true" : undefined}
      data-wrapping={wrapping ? "true" : undefined}
      style={{ "--deg": `${p * 360}deg` } as CSSProperties}
    >
      <div className="st-ring-track" />
      <div className="st-ring-arc" />
      <div className="st-ring-cap st-ring-cap-start" />
      <div className="st-ring-end"><div className="st-ring-cap st-ring-cap-end" /></div>
      {goalTick && <div className="st-ring-tick" data-testid="goal-tick" />}
      <div className="st-ring-center">{children}</div>
    </div>
  );
}

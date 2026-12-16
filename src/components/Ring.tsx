import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./ring.css";

const WRAP_MS = 600;

export function Ring({ progress, label, goalTick, children }: {
  progress: number;
  label: string;
  goalTick?: boolean;
  children: ReactNode;
}) {
  const p = Math.min(1, Math.max(0, progress));
  const prev = useRef(p);
  const timer = useRef<number | undefined>(undefined);
  const [wrapping, setWrapping] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (p < prev.current && !reduced) {
      window.clearTimeout(timer.current);
      setWrapping(true);
      // animation window only, not time counting
      timer.current = window.setTimeout(() => setWrapping(false), WRAP_MS);
    }
    prev.current = p;
  }, [p]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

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

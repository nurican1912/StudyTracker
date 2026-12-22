import { useEffect, useState } from "react";

const REFRESH_MS = 10_000;

// Re-runs a query on mount, whenever the range changes, and every 10 s. A query refresh, not a clock.
export function usePolled<T>(query: () => Promise<T>, deps: unknown[]): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let alive = true;
    const run = () => query().then((v) => alive && setValue(v)).catch(() => {});
    run();
    const id = window.setInterval(run, REFRESH_MS);
    return () => { alive = false; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

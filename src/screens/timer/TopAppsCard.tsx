import { engine } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { appColor, appInitials } from "../../lib/apps";
import { formatDuration } from "../../lib/time";
import { usePolled } from "./usePolled";

export default function TopAppsCard({ fromMs, toMs, limit = 3, className = "" }: {
  fromMs: number;
  toMs: number;
  limit?: number;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const apps = usePolled(() => engine.topApps(fromMs, toMs, limit), [fromMs, toMs, limit]);
  return (
    <section className={`flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card px-3.5 py-3 ${className}`}>
      <h2 className="mb-2 text-[11.5px] font-medium text-muted-fg">{t("topApps.title")}</h2>
      {apps?.length === 0 && <p className="py-[3px] text-[12.5px] text-muted-fg">{t("topApps.empty")}</p>}
      {apps?.map((a) => (
        <div key={a.appKey} className="flex items-center gap-2 py-[3px] text-[12.5px]">
          {a.icon ? (
            <img src={a.icon} alt="" className="size-4 flex-none rounded" />
          ) : (
            <span
              aria-hidden
              className="grid size-4 flex-none place-items-center rounded text-[8px] font-bold text-white"
              style={{ background: appColor(a.appKey) }}
            >
              {appInitials(a.displayName)}
            </span>
          )}
          <b className="min-w-0 flex-1 truncate font-medium">{a.displayName}</b>
          <em className="not-italic tabular-nums text-muted-fg">{formatDuration(a.ms, locale)}</em>
        </div>
      ))}
    </section>
  );
}

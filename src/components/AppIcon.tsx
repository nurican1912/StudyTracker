import { appColor, appInitials } from "../lib/apps";
import type { AppChoice } from "../lib/engine";

export function AppIcon({ app }: { app: AppChoice }) {
  return app.icon ? (
    <img src={app.icon} alt="" className="size-4 flex-none rounded" />
  ) : (
    <span
      aria-hidden
      className="grid size-4 flex-none place-items-center rounded text-[8px] font-bold text-white"
      style={{ background: appColor(app.appKey) }}
    >
      {appInitials(app.displayName)}
    </span>
  );
}

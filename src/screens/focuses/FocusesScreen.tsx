import { useI18n } from "../../lib/i18n";
import type { Snapshot } from "../../lib/engine";

// `snap` is unused until the focus list lands (Task 9).
export default function FocusesScreen(_props: { snap: Snapshot | null }) {
  const { t } = useI18n();
  return (
    <div className="px-6 pb-6 pt-4">
      <h1 className="text-[15px] font-semibold">{t("nav.focuses")}</h1>
      <p className="mt-1 text-[12.5px] text-muted-fg">{t("focuses.intro")}</p>
    </div>
  );
}

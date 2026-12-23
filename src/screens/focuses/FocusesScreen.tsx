import { useState } from "react";
import { Plus } from "lucide-react";
import { engine, type Focus, type Snapshot } from "../../lib/engine";
import { presetName, useFocuses } from "../../lib/focus";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/route";
import { Dialog } from "../../components/Dialog";
import FocusEditor from "./FocusEditor";
import FocusTile from "./FocusTile";

const BTN = "h-8 rounded-[7px] border px-4 text-[12.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export default function FocusesScreen({ snap }: { snap: Snapshot | null }) {
  const { t } = useI18n();
  const timer = snap?.timer;
  const supported = snap?.trackingSupported ?? true;
  // Refetch when the selection changes so the tile left behind shows its final time.
  const { focuses, reload } = useFocuses([timer?.focus?.id]);
  const [editing, setEditing] = useState<Focus | "new" | null>(null);
  const [deleting, setDeleting] = useState<Focus | null>(null);

  const confirmDelete = () => {
    const { id } = deleting!;
    setDeleting(null);
    engine.deleteFocus(id).catch(() => {}).then(reload);
  };

  return (
    <div className="px-6 pb-6 pt-4">
      <h1 className="text-[15px] font-semibold">{t("nav.focuses")}</h1>
      <p className="mt-1 text-[12.5px] text-muted-fg">{t("focuses.intro")}</p>
      {!supported && <p className="mt-2 text-[12px] text-muted-fg">{t("focus.unsupported")}</p>}
      <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        {focuses?.map((f) => {
          // The selected focus shows the engine's number; the polled one lags up to 10 s.
          const selected = timer?.focus?.id === f.id;
          const running = !!timer?.running && timer.kind === "focus" && timer.focus?.id === f.id;
          return (
            <FocusTile
              key={f.id}
              focus={f}
              running={running}
              todayMs={selected && timer ? timer.elapsedMs : f.todayMs}
              supported={supported}
              onStart={() => engine.select(f.id, true).then(() => navigate("timer")).catch(() => {})}
              onGoTimer={() => navigate("timer")}
              onEdit={() => setEditing(f)}
              onDelete={() => setDeleting(f)}
            />
          );
        })}
        <button
          type="button"
          disabled={!supported}
          onClick={() => setEditing("new")}
          className="flex min-h-[172px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-4 text-center text-[12.5px] leading-normal text-muted-fg hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border"
        >
          <Plus aria-hidden className="size-[18px]" />
          <b className="font-medium text-fg">{t("focus.new")}</b>
          {t("focuses.newHint")}
        </button>
      </div>
      {editing && (
        <FocusEditor
          focus={editing === "new" ? null : editing}
          saveLabel={t("editor.save")}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {deleting && (
        <Dialog label={t("focuses.deleteTitle", { name: presetName(deleting, t) })} onClose={() => setDeleting(null)} className="w-[340px]">
          <div className="px-5 pb-4 pt-5">
            <h2 className="text-[14px] font-semibold">{t("focuses.deleteTitle", { name: presetName(deleting, t) })}</h2>
            <p className="mt-1.5 text-[12.5px] text-muted-fg">{t("focuses.deleteBody")}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setDeleting(null)} className={`${BTN} border-border bg-card`}>
                {t("editor.cancel")}
              </button>
              <button type="button" onClick={confirmDelete} className={`${BTN} border-transparent bg-danger text-on-danger`}>
                {t("focuses.delete")}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

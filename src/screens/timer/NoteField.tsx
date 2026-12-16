import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { engine } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";

const DEBOUNCE_MS = 600;

export function NoteField({ day }: { day: string }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  // Read-only until the stored note is in, so typing can never replace it. A failed load stays read-only.
  const [loaded, setLoaded] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef("");
  const dayRef = useRef(day);
  const dirty = useRef(false); // typed since the last save
  const timer = useRef<number>(undefined);

  const flush = (d: string) => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    engine.setNote(d, textRef.current).catch(() => {});
  };

  useEffect(() => {
    dayRef.current = day;
    setLoaded(false);
    textRef.current = "";
    setText("");
    let alive = true;
    engine.getNote(day).then((v) => {
      if (alive) { textRef.current = v; setText(v); setLoaded(true); }
    }).catch(() => {});
    // Runs on day change and unmount: pending text goes to the day it was typed for.
    return () => { alive = false; flush(day); };
  }, [day]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  return (
    <textarea
      ref={area}
      rows={1}
      readOnly={!loaded}
      value={text}
      aria-label={t("note.label")}
      placeholder={t("note.placeholder")}
      onChange={(e) => {
        textRef.current = e.target.value;
        dirty.current = true;
        setText(e.target.value);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => flush(dayRef.current), DEBOUNCE_MS);
      }}
      onBlur={() => flush(dayRef.current)}
      className="mt-2.5 block w-full resize-none overflow-hidden rounded-md border border-border bg-card px-3 py-[9px] text-[12.5px] text-fg placeholder:text-muted-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
    />
  );
}

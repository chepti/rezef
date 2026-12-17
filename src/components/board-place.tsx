"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, X } from "lucide-react";

export type PlacingItem = { url: string; title: string; image: string | null };

// מצב "פרפר": פריט שהגיע מחומר פתוח צמוד לעכבר, ולחיצה על שיעור מניחה אותו שם.
// במגע אין עכבר, ולכן הפריט מוצג גם בסרגל העליון והנחה היא בהקשה על שיעור.
export default function PlaceMode({ item, busy, onPlace, onCancel }: { item: PlacingItem; busy: boolean; onPlace: (lessonId: number) => void; onCancel: () => void }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const over = useRef<Element | null>(null);
  const place = useRef(onPlace);
  const cancel = useRef(onCancel);
  useEffect(() => {
    place.current = onPlace;
    cancel.current = onCancel;
  });

  useEffect(() => {
    document.body.classList.add("rzf-placing");
    const lessonAt = (t: EventTarget | null) => (t instanceof Element ? t.closest('[id^="lesson-col-"]') : null);
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      setPos({ x: e.clientX, y: e.clientY });
      const el = lessonAt(e.target);
      if (el !== over.current) {
        over.current?.classList.remove("rzf-place-over");
        el?.classList.add("rzf-place-over");
        over.current = el;
      }
    };
    const click = (e: MouseEvent) => {
      const el = lessonAt(e.target);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      place.current(Number(el.id.slice("lesson-col-".length)));
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel.current();
    };
    window.addEventListener("pointermove", move);
    document.addEventListener("click", click, true);
    window.addEventListener("keydown", key);
    return () => {
      document.body.classList.remove("rzf-placing");
      over.current?.classList.remove("rzf-place-over");
      window.removeEventListener("pointermove", move);
      document.removeEventListener("click", click, true);
      window.removeEventListener("keydown", key);
    };
  }, []);

  const thumb = item.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
  ) : (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-soft text-blue-dark">
      <BookOpen size={18} strokeWidth={2} />
    </span>
  );

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-[60] flex justify-center p-3" role="status" aria-live="polite">
        <div className="flex max-w-2xl items-center gap-3 rounded-full border-2 border-blue bg-white py-2 pe-3 ps-4 shadow-xl">
          {thumb}
          <p className="min-w-0 text-sm">
            <span className="block truncate font-bold">{item.title}</span>
            <span className="block text-muted">{busy ? "מוסיפים…" : "לוחצים על השיעור שאליו להוסיף. אפשר לעבור בין נושאים בלשוניות"}</span>
          </p>
          <button type="button" className="btn btn-ghost shrink-0 !py-1.5" onClick={onCancel} data-tip="ביטול (Esc)">
            <X size={16} strokeWidth={2} /> ביטול
          </button>
        </div>
      </div>
      {pos && (
        <div className="rzf-butterfly pointer-events-none fixed z-[70] flex w-64 items-center gap-2.5 rounded-2xl border-2 border-blue bg-white p-2 shadow-2xl" style={{ left: pos.x + 16, top: pos.y + 16 }}>
          {thumb}
          <p className="line-clamp-2 text-sm font-medium">{item.title}</p>
        </div>
      )}
    </>
  );
}

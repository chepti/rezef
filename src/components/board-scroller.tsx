"use client";

import { type RefObject, useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";

// חיצי גלילה גדולים בשני צדי אזור השיעורים. מופיעים רק לכיוון שיש בו עוד תוכן.
// כל הכיוונים בהנחת RTL: scrollLeft הוא 0 בהתחלה (ימין) ושלילי ככל שמתקדמים שמאלה.
export function ScrollArrows({ scrollRef, watchKey, color }: { scrollRef: RefObject<HTMLDivElement | null>; watchKey: unknown; color: string }) {
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const update = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const pos = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setCanPrev(pos > 2);
    setCanNext(pos < max - 2);
  }, [scrollRef]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [scrollRef, update, watchKey]);

  function page(direction: 1 | -1) {
    const el = scrollRef.current;
    if (!el) return;
    // direction 1 = קדימה (שמאלה, scrollLeft יורד)
    el.scrollBy({ left: -direction * Math.max(320, el.clientWidth * 0.8), behavior: "smooth" });
  }

  // data-tip קובע position: relative, ולכן המיקום המוחלט יושב על עטיפה.
  const btn = "flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-lg ring-1 ring-black/5 transition hover:scale-105";
  return (
    <>
      {canPrev && (
        <span className="absolute top-1/3 z-20" style={{ right: "-0.6rem" }}>
          <button className={btn} style={{ color }} data-tip="שיעורים קודמים" aria-label="שיעורים קודמים" onClick={() => page(-1)}>
            <ChevronRight size={24} strokeWidth={2.25} />
          </button>
        </span>
      )}
      {canNext && (
        <span className="absolute top-1/3 z-20" style={{ left: "-0.6rem" }}>
          <button className={btn} style={{ color }} data-tip="שיעורים הבאים" data-tip-edge="left" aria-label="שיעורים הבאים" onClick={() => page(1)}>
            <ChevronLeft size={24} strokeWidth={2.25} />
          </button>
        </span>
      )}
    </>
  );
}

export type TimelineLesson = { id: number; hasItems: boolean; open: boolean; title: string };

// ציר שיעורים: עיגול ממוספר לכל שיעור על קו ברור. מלא = יש בו פריטים, טבעת ירוקה = פתוח לתלמידים.
// לחיצה גוללת לשיעור ובוחרת אותו.
export function LessonTimeline({
  lessons,
  activeId,
  color,
  onPick,
}: {
  lessons: TimelineLesson[];
  activeId: number | null;
  color: string;
  onPick: (id: number) => void;
}) {
  if (lessons.length === 0) return null;
  return (
    <ol className="relative flex items-center gap-2.5 overflow-x-auto no-scrollbar px-2 py-3" aria-label="ציר השיעורים">
      <span className="pointer-events-none absolute inset-x-2 top-1/2 h-[3px] -translate-y-1/2 rounded-full" style={{ background: color, opacity: 0.25 }} aria-hidden />
      {lessons.map((l, i) => (
        <li key={l.id} className="relative shrink-0">
          <button
            type="button"
            onClick={() => onPick(l.id)}
            aria-current={l.id === activeId}
            aria-label={`שיעור ${i + 1}: ${l.title}`}
            data-tip={`${l.title}${l.open ? " · פתוח לתלמידים" : ""}${l.hasItems ? "" : " · ריק"}`}
            className={`relative flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular-nums transition ${
              l.id === activeId ? "scale-110 shadow-md" : "hover:scale-105"
            }`}
            style={
              l.hasItems
                ? { background: color, color: "#fff", boxShadow: l.id === activeId ? `0 0 0 3px #fff, 0 0 0 5px ${color}` : undefined }
                : { background: "#fff", color, border: `2px dashed ${color}`, boxShadow: l.id === activeId ? `0 0 0 3px #fff, 0 0 0 5px ${color}` : undefined }
            }
          >
            {i + 1}
            {l.open && (
              <span className="absolute -bottom-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full bg-green-600 text-white ring-2 ring-white" aria-hidden>
                <Eye size={9} strokeWidth={3} />
              </span>
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}

"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

export type TourStep = {
  // סלקטור CSS של האלמנט להדגשה. בלי סלקטור, או אם האלמנט לא קיים כרגע בדף: כרטיס במרכז המסך.
  target?: string;
  title: string;
  body: string;
};

const KEY = (id: string) => `rezef-tour-${id}`;
const EVENT = "rezef:start-tour";

// מתחיל סיור בדף הנוכחי (משמש כפתורי "סיור מודרך").
export function startTour(id: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
}

export function tourSeen(id: string): boolean {
  try {
    return localStorage.getItem(KEY(id)) === "1";
  } catch {
    return true;
  }
}

// הכרטיס של הסיור נושא aria-label עם כותרת השלב, שעלולה להתאים לסלקטור: מדלגים עליו.
function findTarget(sel: string): Element | null {
  // רק אלמנט גלוי (ל-display:none אין מלבן), כדי שכפתור שקיים רק בדסקטופ או רק בטלפון לא יתפוס את השלב.
  return Array.from(document.querySelectorAll(sel)).find((e) => !e.closest("[data-tour-overlay]") && e.getClientRects().length > 0) ?? null;
}

type Rect = { top: number; left: number; width: number; height: number };

// סיור מודרך: מדגיש אלמנט אחרי אלמנט, עם הסבר קצר וכפתורי הבא/הקודם/דלג.
// auto: מתחיל לבד בכניסה הראשונה לדף (הזיכרון הוא בדפדפן). שלבים שהאלמנט שלהם לא קיים נשארים כהסבר כללי במרכז.
export default function Tour({ id, steps, auto = true, delay = 900 }: { id: string; steps: TourStep[]; auto?: boolean; delay?: number }) {
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);

  const finish = useCallback(() => {
    setIndex(null);
    try {
      localStorage.setItem(KEY(id), "1");
    } catch {
      // בלי אחסון, הסיור פשוט יוצע שוב.
    }
  }, [id]);

  useEffect(() => {
    const onStart = (e: Event) => {
      if ((e as CustomEvent<string>).detail === id) setIndex(0);
    };
    window.addEventListener(EVENT, onStart);
    let timer: ReturnType<typeof setTimeout> | undefined;
    // ?tour=<id> בכתובת (מדף העזרה) מתחיל את הסיור גם אם כבר נראה.
    const forced = new URLSearchParams(window.location.search).get("tour") === id;
    if (forced || (auto && !tourSeen(id))) timer = setTimeout(() => setIndex(0), delay);
    return () => {
      window.removeEventListener(EVENT, onStart);
      if (timer) clearTimeout(timer);
    };
  }, [id, auto, delay]);

  const step = index != null ? steps[index] : null;

  const measure = useCallback(() => {
    if (!step?.target) return setRect(null);
    const el = findTarget(step.target);
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  useLayoutEffect(() => {
    if (!step) return;
    const el = step.target ? findTarget(step.target) : null;
    el?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" as ScrollBehavior });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, measure]);

  useEffect(() => {
    if (index == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowLeft") setIndex((i) => (i != null && i < steps.length - 1 ? i + 1 : i));
      if (e.key === "ArrowRight") setIndex((i) => (i != null && i > 0 ? i - 1 : i));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, steps.length, finish]);

  if (index == null || !step) return null;

  const last = index === steps.length - 1;
  const pad = 8;
  const cardW = 340;
  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  let cardStyle: React.CSSProperties;
  if (rect) {
    // מתחת לאלמנט אם יש מקום, אחרת מעליו; אופקית ממורכז עליו וצמוד לגבולות המסך.
    const below = rect.top + rect.height + pad + 200 < vh;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - cardW / 2), vw - cardW - 12);
    cardStyle = below ? { top: rect.top + rect.height + pad + 10, left } : { bottom: vh - rect.top + pad + 10, left };
  } else {
    cardStyle = { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
  }

  return (
    <div data-tour-overlay className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label={step.title}>
      {/* שכבת ההכהיה: חיתוך סביב האלמנט המודגש */}
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-2xl transition-all duration-200"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.55), 0 0 0 3px #fff",
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-900/55" />
      )}
      {/* לחיצה על הרקע לא סוגרת: כדי שלא ייסגר בטעות באמצע */}
      <div className="fixed inset-0" onClick={(e) => e.stopPropagation()} />
      <div
        className="fixed rounded-3xl border border-line bg-white p-5 shadow-2xl"
        style={{ width: cardW, maxWidth: "calc(100vw - 24px)", ...cardStyle }}
      >
        <button type="button" className="btn-icon absolute end-3 top-3 !p-1" aria-label="סגירת הסיור" onClick={finish}>
          <X size={16} strokeWidth={2} />
        </button>
        <p className="text-xs font-medium text-blue-dark">
          {index + 1} מתוך {steps.length}
        </p>
        <h3 className="mt-1 text-lg font-extrabold">{step.title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-ink/85">{step.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <div className="flex gap-1" aria-hidden>
            {steps.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-blue" : "w-1.5 bg-line"}`} />
            ))}
          </div>
          <div className="ms-auto flex gap-2">
            {index > 0 ? (
              <button type="button" className="btn btn-ghost !py-1.5" onClick={() => setIndex(index - 1)}>
                <ArrowRight size={15} strokeWidth={2} /> הקודם
              </button>
            ) : (
              <button type="button" className="btn btn-ghost !py-1.5" onClick={finish}>
                דלגו
              </button>
            )}
            <button type="button" className="btn btn-primary !py-1.5" onClick={() => (last ? finish() : setIndex(index + 1))} autoFocus>
              {last ? "סיימנו" : "הבא"} {!last && <ArrowLeft size={15} strokeWidth={2} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

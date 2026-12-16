"use client";

import { useEffect, useRef, useState } from "react";
import { Lightbulb, Quote, RefreshCw, Sparkles, X } from "lucide-react";
import { shuffled, type Fun } from "@/lib/fun";

const META = {
  fact: { label: "ידעת?", icon: Lightbulb, tone: "bg-amber-400/20 text-amber-600" },
  quote: { label: "לחשוב עליו", icon: Quote, tone: "bg-blue-soft text-blue-dark" },
  think: { label: "אתגר קטן", icon: Sparkles, tone: "bg-orange/15 text-orange" },
} as const;

// הפתעה לסקרנים: אחרי זמן שהייה בדף מופיעה נורה קטנה. לחיצה פותחת ״ידעת?״, ציטוט או אתגר מחשבה, ו״עוד אחד״ מחליף.
// לא קופצת על המסך, לא חוסמת כלום, ואפשר להתעלם ממנה.
export default function FunBubble({ afterMs = 45000 }: { afterMs?: number }) {
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<Fun | null>(null);
  const queue = useRef<Fun[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setShown(true), afterMs);
    return () => clearTimeout(t);
  }, [afterMs]);

  function next() {
    if (queue.current.length === 0) queue.current = shuffled();
    setCurrent(queue.current.pop() ?? null);
  }

  if (!shown) return null;
  const meta = current ? META[current.kind] : null;

  return (
    <div className="pointer-events-none fixed bottom-14 start-4 z-40 flex flex-col items-start gap-2">
      {open && current && meta && (
        <div className="rz-pop pointer-events-auto w-72 max-w-[calc(100vw-2rem)] rounded-3xl border border-line bg-white p-4 shadow-xl" role="status">
          <div className="mb-2 flex items-center gap-2">
            <span className={`flex h-8 w-8 items-center justify-center rounded-full ${meta.tone}`}>
              <meta.icon size={17} strokeWidth={2} />
            </span>
            <span className="flex-1 text-sm font-extrabold">{meta.label}</span>
            <button type="button" className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-page" onClick={() => setOpen(false)} aria-label="סגירה">
              <X size={15} strokeWidth={2} />
            </button>
          </div>
          <p className="leading-relaxed">{current.text}</p>
          {current.by && <p className="mt-1.5 text-sm text-muted">{current.by}</p>}
          <button type="button" className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm transition hover:border-blue hover:bg-blue-soft" onClick={next}>
            <RefreshCw size={14} strokeWidth={2} /> עוד אחד
          </button>
        </div>
      )}
      {!open && (
        <button
          type="button"
          className="pointer-events-auto flex h-12 w-12 animate-bounce items-center justify-center rounded-full bg-amber-400 text-white shadow-lg ring-4 ring-white transition hover:scale-110 hover:animate-none"
          style={{ animationIterationCount: 3 }}
          aria-label="הפתעה קטנה"
          title="הפתעה קטנה"
          onClick={() => {
            if (!current) next();
            setOpen(true);
          }}
        >
          <Lightbulb size={24} strokeWidth={2} />
        </button>
      )}
    </div>
  );
}

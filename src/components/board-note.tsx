"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, Library, X } from "lucide-react";

// טקסט עם קישורים לחיצים. שורה ריקה מפרידה בין קטעים.
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="text-blue-dark underline break-all">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

// פריט "רקע" טקסטואלי מהפריסה: רק המורה רואה אותו. נפתח לקריאה, ואפשר להעתיק את כולו.
export default function NoteCard({
  title,
  text,
  expanded,
  onToggle,
  onDelete,
  dragHandle,
}: {
  title: string;
  text: string;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
  dragHandle: React.HTMLAttributes<HTMLDivElement>;
}) {
  const [copied, setCopied] = useState(false);
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <>
      <div className="flex items-center gap-2.5 p-1.5 cursor-grab touch-none" {...dragHandle}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-page text-muted" data-tip="רקע למורה: התלמידים לא רואים">
          <Library size={17} strokeWidth={2} />
        </span>
        <button type="button" className="min-w-0 flex-1 truncate text-start text-sm font-medium hover:text-blue-dark" aria-expanded={expanded} onClick={onToggle} onPointerDown={stop}>
          {title}
        </button>
        <button type="button" className="btn-icon !p-1 text-muted" aria-label={expanded ? "סגירה" : "פתיחה"} onPointerDown={stop} onClick={onToggle}>
          {expanded ? <ChevronUp size={15} strokeWidth={2} /> : <ChevronDown size={15} strokeWidth={2} />}
        </button>
      </div>
      {expanded && (
        <div className="flex flex-col gap-2 px-2.5 pb-2.5" onPointerDown={stop}>
          <div className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl bg-page/60 px-3 py-2 text-sm leading-relaxed">
            <Linkified text={text} />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-blue-dark transition hover:bg-blue-soft"
              onClick={() => {
                navigator.clipboard?.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check size={14} strokeWidth={2} /> : <Copy size={14} strokeWidth={2} />} {copied ? "הועתק" : "העתקה"}
            </button>
            <span className="text-[0.7rem] text-muted">רקע למורה מהפריסה</span>
            <button type="button" className="btn-icon ms-auto !p-1 text-muted" data-tip="הסרה מהשיעור" aria-label="הסרה מהשיעור" onClick={onDelete}>
              <X size={15} strokeWidth={2} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

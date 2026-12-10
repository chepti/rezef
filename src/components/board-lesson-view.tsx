"use client";

import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, FileText, Minimize2, Minus, MonitorPlay, Pin, Plus, Trash2 } from "lucide-react";
import { minutesOf } from "@/lib/duration";

type ViewItem = {
  id: number;
  phase: string | null;
  note: string;
  isAssignment: boolean;
  duration: string | null;
  item: { title: string; url: string; imageUrl: string | null; kind: string; contentType: string | null; meta?: unknown };
};
export type ViewLesson = { id: number; title: string; items: ViewItem[] };
type Patch = Partial<Pick<ViewItem, "phase" | "note" | "isAssignment" | "duration">>;

// צבע עדין לכל שלב: רקע הכרטיס, קו צד, וצבע הצ'יפ.
const PHASE_STYLE: Record<string, { bg: string; line: string; text: string }> = {
  הקניה: { bg: "#eaf2ff", line: "#6aa0f0", text: "#1e4fa3" },
  תרגול: { bg: "#e8f7ee", line: "#5cbf85", text: "#1d7a47" },
  הערכה: { bg: "#fff1e3", line: "#f0a35c", text: "#a3591a" },
  רקע: { bg: "#f1f1f4", line: "#a9a9b8", text: "#5b5b6b" },
  העשרה: { bg: "#f6eafc", line: "#bb86e0", text: "#7a3fa0" },
};
const NONE_STYLE = { bg: "#ffffff", line: "#dcdce4", text: "#6b6b7b" };
const PHASES = ["הקניה", "תרגול", "הערכה", "רקע", "העשרה"];
// השלבים שחסרים בשיעור "מלא": אלה שהמורה צריכה לראות שאין להם כיסוי.
const CORE = ["הקניה", "תרגול", "הערכה"];
const QUICK = [2, 5, 10, 15, 20, 30, 45];

function MinutesField({ value, onSave }: { value: number; onSave: (m: number) => void }) {
  const [draft, setDraft] = useState(value ? String(value) : "");
  const commit = (raw: string) => {
    const n = Math.max(0, Math.min(240, Math.round(Number(raw) || 0)));
    setDraft(n ? String(n) : "");
    if (n !== value) onSave(n);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <button type="button" className="btn-icon !border !border-line !bg-white !p-1.5" aria-label="פחות דקה" onClick={() => commit(String(Math.max(0, value - 1)))}>
          <Minus size={14} strokeWidth={2} />
        </button>
        <label className="flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1 text-sm">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={240}
            className="w-10 bg-transparent text-center font-bold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            value={draft}
            placeholder="0"
            aria-label="משך בדקות"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <span className="text-muted">דק׳</span>
        </label>
        <button type="button" className="btn-icon !border !border-line !bg-white !p-1.5" aria-label="עוד דקה" onClick={() => commit(String(value + 1))}>
          <Plus size={14} strokeWidth={2} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            className={`rounded-full px-2 py-0.5 text-[0.7rem] font-medium tabular-nums transition ${value === q ? "bg-ink text-white" : "bg-white/80 text-muted hover:bg-white"}`}
            onClick={() => commit(String(q))}
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

function Card({ li, onChange, onDelete, onPreview }: { li: ViewItem; onChange: (p: Patch) => void; onDelete: () => void; onPreview: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `li-${li.id}` });
  const [note, setNote] = useState(li.note);
  const st = (li.phase && PHASE_STYLE[li.phase]) || NONE_STYLE;
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1, background: st.bg, borderColor: st.line }}
      className="flex flex-col overflow-hidden rounded-3xl border-2 shadow-sm"
    >
      <div className="relative aspect-video cursor-grab touch-none bg-white/60" {...attributes} {...listeners}>
        {li.item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={li.item.imageUrl} alt="" draggable={false} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center" style={{ color: st.line }}>
            <FileText size={48} strokeWidth={1.5} />
          </div>
        )}
        {li.item.contentType && <span className="absolute start-2 top-2 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium shadow-sm">{li.item.contentType}</span>}
        {minutesOf(li.duration) > 0 && (
          <span className="absolute bottom-2 end-2 rounded-full bg-ink/80 px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">{minutesOf(li.duration)} דק׳</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3.5">
        <button type="button" className="text-start text-base font-bold leading-snug hover:underline" onClick={onPreview}>
          {li.item.title}
        </button>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="שלב">
          {PHASES.map((p) => {
            const on = li.phase === p;
            const s = PHASE_STYLE[p];
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                className="rounded-full border px-2.5 py-0.5 text-xs font-medium transition"
                style={on ? { background: s.line, borderColor: s.line, color: "#fff" } : { background: "rgba(255,255,255,.7)", borderColor: "transparent", color: s.text }}
                onClick={() => onChange({ phase: on ? null : p })}
              >
                {p}
              </button>
            );
          })}
        </div>
        <MinutesField key={minutesOf(li.duration)} value={minutesOf(li.duration)} onSave={(m) => onChange({ duration: m ? String(m) : null })} />
        <textarea
          rows={2}
          value={note}
          placeholder="איך אשתמש בזה בשיעור?"
          className="block w-full resize-none rounded-2xl border border-white/80 bg-white/70 px-3 py-2 text-sm outline-none focus:border-blue"
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== li.note && onChange({ note })}
        />
        <div className="mt-auto flex items-center gap-2">
          <button
            type="button"
            aria-pressed={li.isAssignment}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
              li.isAssignment ? "border-orange/60 bg-orange/15 text-orange" : "border-transparent bg-white/70 text-muted hover:bg-white"
            }`}
            data-tip={li.isAssignment ? "מטלה: התלמידים מגישים. לחצו לביטול" : "סימון כמטלה להגשה"}
            onClick={() => onChange({ isAssignment: !li.isAssignment })}
          >
            {li.isAssignment ? <Check size={13} strokeWidth={2} /> : <Pin size={13} strokeWidth={2} />} מטלה
          </button>
          <button type="button" className="btn-icon ms-auto !p-1.5" aria-label="הסרה מהשיעור" data-tip="הסרה מהשיעור" onClick={onDelete}>
            <Trash2 size={15} strokeWidth={2} />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function LessonView({
  lesson,
  color,
  dropTarget,
  onClose,
  onPresent,
  onItemChange,
  onItemDelete,
  onPreview,
}: {
  lesson: ViewLesson;
  color: string;
  dropTarget: boolean;
  onClose: () => void;
  onPresent: () => void;
  onItemChange: (id: number, patch: Patch) => void;
  onItemDelete: (id: number) => void;
  onPreview: (id: number) => void;
}) {
  const { setNodeRef } = useDroppable({ id: `lesson-${lesson.id}` });
  const items = lesson.items.filter((li) => li.item.kind !== "note");
  const byPhase = new Map<string, number>();
  let total = 0;
  let unset = 0;
  for (const li of items) {
    const m = minutesOf(li.duration);
    total += m;
    const key = li.phase ?? "ללא שלב";
    byPhase.set(key, (byPhase.get(key) ?? 0) + m);
    if (!m) unset++;
  }
  const missing = CORE.filter((p) => !items.some((li) => li.phase === p));
  const assignments = items.filter((li) => li.isAssignment).length;
  const segments = [...PHASES, "ללא שלב"].map((p) => ({ p, m: byPhase.get(p) ?? 0 })).filter((s) => s.m > 0);

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col gap-4 rounded-3xl border-2 bg-white/70 p-4 transition ${dropTarget ? "border-blue ring-4 ring-blue/20" : ""}`}
      style={dropTarget ? undefined : { borderColor: color }}
      aria-label={`תצוגה מורחבת: ${lesson.title}`}
    >
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="min-w-0 flex-1 text-2xl font-extrabold">{lesson.title}</h2>
        {items.length > 0 && (
          <button className="btn btn-ghost" onClick={onPresent}>
            <MonitorPlay size={16} strokeWidth={2} /> הצגה בכיתה
          </button>
        )}
        <button className="btn btn-primary" onClick={onClose}>
          <Minimize2 size={16} strokeWidth={2} /> חזרה לתצוגת הרצף
        </button>
      </header>

      {/* מאזן השיעור: חלוקת הזמן לפי שלבים, מה חסר, וכמה מטלות */}
      <section className="flex flex-col gap-2 rounded-2xl bg-white p-3.5 shadow-sm" aria-label="מאזן השיעור">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
          <span className="text-lg font-extrabold tabular-nums">{total} דקות מתוכננות</span>
          <span className="text-muted">{items.length} פריטים</span>
          {assignments > 0 && <span className="text-orange">{assignments} מטלות</span>}
          {unset > 0 && <span className="text-muted">{unset} בלי משך</span>}
        </div>
        {total > 0 && (
          <div className="flex h-3 overflow-hidden rounded-full bg-line/50">
            {segments.map((s) => (
              <span key={s.p} style={{ width: `${(s.m / total) * 100}%`, background: (PHASE_STYLE[s.p] ?? NONE_STYLE).line }} data-tip={`${s.p}: ${s.m} דק׳`} />
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5 text-xs">
          {segments.map((s) => (
            <span key={s.p} className="rounded-full px-2.5 py-0.5 font-medium tabular-nums" style={{ background: (PHASE_STYLE[s.p] ?? NONE_STYLE).bg, color: (PHASE_STYLE[s.p] ?? NONE_STYLE).text }}>
              {s.p} {s.m} דק׳
            </span>
          ))}
          {missing.map((p) => (
            <span key={p} className="rounded-full border border-dashed border-line px-2.5 py-0.5 text-muted">
              חסר: {p}
            </span>
          ))}
        </div>
      </section>

      <SortableContext items={items.map((li) => `li-${li.id}`)} strategy={rectSortingStrategy}>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(17rem,1fr))]">
          {items.map((li) => (
            <Card key={li.id} li={li} onChange={(p) => onItemChange(li.id, p)} onDelete={() => onItemDelete(li.id)} onPreview={() => onPreview(li.id)} />
          ))}
        </div>
      </SortableContext>
      {items.length === 0 && <p className="py-8 text-center text-muted">השיעור ריק. גוררים לכאן פריטים מהמאגר שלמטה.</p>}
    </div>
  );
}

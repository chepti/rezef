"use client";

import { Fragment, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, ChevronDown, Copy, ExternalLink, FileText, Info, Library, Lightbulb, Minimize, Minus, MoreHorizontal, MonitorPlay, Pin, Plus, Scissors, Timer, Trash2, X } from "lucide-react";
import { Menu, MenuDivider, MenuItem, PickPill } from "./ui-menu";
import { minutesOf } from "@/lib/duration";

type ViewItem = {
  id: number;
  itemId: number;
  phase: string | null;
  note: string;
  isAssignment: boolean;
  duration: string | null;
  sessionBreak?: boolean;
  item: { title: string; url: string; imageUrl: string | null; kind: string; contentType: string | null; meta?: unknown };
};
export type ViewLesson = { id: number; title: string; items: ViewItem[] };
type TypeOpt = { name: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; color?: string };
type Patch = Partial<Pick<ViewItem, "phase" | "note" | "isAssignment" | "duration" | "sessionBreak">>;

// פיצול שיעור (שבוע) לכמה מפגשים: פריט שמסומן sessionBreak פותח מפגש חדש. הפריט הראשון אף פעם לא פותח (אין מה לפצל לפניו).
export function sessionsOf(items: { id: number; duration: string | null; sessionBreak?: boolean; item: { kind: string } }[]) {
  const starts = new Map<number, number>();
  const minutes: number[] = [0];
  items.forEach((li, i) => {
    if (i > 0 && li.sessionBreak) {
      starts.set(li.id, minutes.length + 1);
      minutes.push(0);
    }
    if (li.item.kind !== "note") minutes[minutes.length - 1] += minutesOf(li.duration);
  });
  return { starts, minutes, has: minutes.length > 1 };
}

// הקו בין מפגשים באותו שיעור: קו עדין עם תווית, ואיקס לביטול הפיצול.
export function SessionDivider({ n, minutes, onRemove, className = "" }: { n: number; minutes: number; onRemove?: () => void; className?: string }) {
  return (
    <div className={`flex items-center gap-2 text-xs font-bold text-muted ${className}`} role="separator" aria-label={`מפגש ${n}`}>
      <span className="h-0 flex-1 border-t-2 border-dashed border-line" />
      <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5">
        <Scissors size={12} strokeWidth={2} /> מפגש {n}
        {minutes > 0 && <span className="font-medium"> · {minutes} דק׳</span>}
        {onRemove && (
          <button type="button" className="btn-icon !p-0.5" data-tip="ביטול הפיצול: המפגש מתאחד עם הקודם" aria-label="ביטול הפיצול" onClick={onRemove}>
            <X size={12} strokeWidth={2} />
          </button>
        )}
      </span>
      <span className="h-0 flex-1 border-t-2 border-dashed border-line" />
    </div>
  );
}

// צבע עדין לכל שלב: רקע הכרטיס, קו צד, וצבע הצ'יפ.
const PHASE_STYLE: Record<string, { bg: string; line: string; text: string }> = {
  הקניה: { bg: "#eaf2ff", line: "#6aa0f0", text: "#1e4fa3" },
  תרגול: { bg: "#e8f7ee", line: "#5cbf85", text: "#1d7a47" },
  הערכה: { bg: "#fff1e3", line: "#f0a35c", text: "#a3591a" },
  רקע: { bg: "#f1f1f4", line: "#a9a9b8", text: "#5b5b6b" },
  העשרה: { bg: "#f6eafc", line: "#bb86e0", text: "#7a3fa0" },
};
// צבעי פס ההתקדמות: רכים יותר מקווי הכרטיסים.
const BAR: Record<string, string> = { הקניה: "#9cc2f5", תרגול: "#9ad8b3", הערכה: "#f6c99a", רקע: "#cfcfdb", העשרה: "#d9b8ee", "ללא שלב": "#e6e6ee" };
const NONE_STYLE = { bg: "#ffffff", line: "#dcdce4", text: "#6b6b7b" };
const PHASES = ["הקניה", "תרגול", "הערכה", "רקע", "העשרה"];
// השלבים שחסרים בשיעור "מלא": אלה שהמורה צריכה לראות שאין להם כיסוי.
const CORE = ["הקניה", "תרגול", "הערכה"];

function MinutesField({ value, onSave }: { value: number; onSave: (m: number) => void }) {
  const [draft, setDraft] = useState(value ? String(value) : "");
  const commit = (raw: string) => {
    const n = Math.max(0, Math.min(240, Math.round(Number(raw) || 0)));
    setDraft(n ? String(n) : "");
    if (n !== value) onSave(n);
  };
  return (
    <div className="flex items-center gap-1" data-tip="משך בדקות. אפשר גם להקליד מספר מדויק">
      <button type="button" className="btn-icon !bg-white/80 !p-1" aria-label="פחות דקה" onClick={() => commit(String(Math.max(0, value - 1)))}>
        <Minus size={13} strokeWidth={2} />
      </button>
      <label className="flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-xs">
        <Timer size={12} strokeWidth={2} className="text-muted" />
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={240}
          list="lesson-minutes"
          className="w-9 bg-transparent text-center text-sm font-bold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          value={draft}
          placeholder="0"
          aria-label="משך בדקות"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <span className="text-muted">דק׳</span>
      </label>
      <button type="button" className="btn-icon !bg-white/80 !p-1" aria-label="עוד דקה" onClick={() => commit(String(value + 1))}>
        <Plus size={13} strokeWidth={2} />
      </button>
    </div>
  );
}

const NOTE_PROMPTS = [
  "איך אפתח את זה? שאלה, תמונה, סיפור קצר…",
  "מה אני רוצה שהתלמידים יגידו אחרי זה?",
  "איפה כדאי לעצור ולשאול את הכיתה?",
  "טיפ לעצמי: מה לא לשכוח כאן?",
  "איך אדע שהבינו? שאלה, דוגמה, משימה קטנה…",
];

function NoteStrip({ li, onDelete }: { li: ViewItem; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `li-${li.id}` });
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = String((li.item.meta as { text?: string } | undefined)?.text ?? "");
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1, background: PHASE_STYLE["רקע"].bg, borderColor: PHASE_STYLE["רקע"].line }}
      className="flex flex-col gap-2 rounded-3xl border-2 border-dashed p-3.5"
    >
      <div className="flex cursor-grab touch-none items-center gap-2" {...attributes} {...listeners}>
        <Library size={18} strokeWidth={2} className="shrink-0 text-muted" />
        <h3 className="min-w-0 flex-1 truncate font-bold">{li.item.title}</h3>
        <button
          type="button"
          className="btn-icon !p-1.5"
          data-tip={copied ? "הועתק" : "העתקת הטקסט"}
          aria-label="העתקת הטקסט"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            });
          }}
        >
          {copied ? <Check size={15} strokeWidth={2} /> : <Copy size={15} strokeWidth={2} />}
        </button>
        <button type="button" className="btn-icon !p-1.5" aria-label="הסרה" onPointerDown={(e) => e.stopPropagation()} onClick={onDelete}>
          <Trash2 size={15} strokeWidth={2} />
        </button>
      </div>
      <p className={`whitespace-pre-wrap text-sm leading-relaxed text-ink/80 ${open ? "" : "line-clamp-6"}`}>{text}</p>
      {text.length > 240 && (
        <button type="button" className="self-start text-xs font-medium text-blue-dark" onClick={() => setOpen((v) => !v)}>
          {open ? "פחות" : "עוד"}
        </button>
      )}
    </article>
  );
}

function Card({ li, types, onType, onChange, onDelete, onPreview }: { types: TypeOpt[]; onType: (type: string) => void; li: ViewItem; onChange: (p: Patch) => void; onDelete: () => void; onPreview: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `li-${li.id}` });
  const [note, setNote] = useState(li.note);
  const st = (li.phase && PHASE_STYLE[li.phase]) || NONE_STYLE;
  const prompt = NOTE_PROMPTS[li.id % NOTE_PROMPTS.length];
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1, background: st.bg, borderColor: st.line }}
      className="flex flex-col overflow-hidden rounded-3xl border-2 shadow-sm"
    >
      <div className="relative h-40 shrink-0 cursor-grab touch-none bg-white/60" {...attributes} {...listeners}>
        {li.item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={li.item.imageUrl} alt="" draggable={false} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center" style={{ color: st.line }}>
            <FileText size={48} strokeWidth={1.5} />
          </div>
        )}
        <span className="absolute start-2 top-2" onPointerDown={(e) => e.stopPropagation()}>
          <Menu
            ariaLabel="סוג הפעילות"
            width={190}
            buttonClass="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium shadow-sm hover:bg-white"
            button={
              <>
                {li.item.contentType || "סוג"} <ChevronDown size={12} strokeWidth={2} />
              </>
            }
          >
            {(close) => (
              <>
                {types.map((t) => (
                  <MenuItem
                    key={t.name}
                    icon={<t.icon size={15} strokeWidth={2} />}
                    label={t.name}
                    checked={li.item.contentType === t.name}
                    onSelect={() => {
                      onType(t.name);
                      close();
                    }}
                  />
                ))}
              </>
            )}
          </Menu>
        </span>
        {li.isAssignment && (
          <span className="absolute end-2 top-2 inline-flex items-center gap-1 rounded-full bg-orange px-2.5 py-0.5 text-xs font-bold text-white shadow-sm">
            <Pin size={12} strokeWidth={2} /> מטלה
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3.5">
        <div className="flex items-start gap-1">
          <button type="button" className="line-clamp-2 min-h-[2.8rem] flex-1 text-start text-base font-bold leading-snug hover:underline" onClick={onPreview}>
            {li.item.title}
          </button>
          <button type="button" className="btn-icon !p-1.5" data-tip="תצוגה מקדימה" aria-label="תצוגה מקדימה" onClick={onPreview}>
            <Info size={16} strokeWidth={2} />
          </button>
          <a className="btn-icon !p-1.5" data-tip="פתיחה בלשונית חדשה" aria-label="פתיחה בלשונית חדשה" href={li.item.url} target="_blank" rel="noopener noreferrer" draggable={false}>
            <ExternalLink size={16} strokeWidth={2} />
          </a>
          <Menu ariaLabel="פעולות נוספות" tip="עוד" button={<MoreHorizontal size={17} strokeWidth={2} />} width={220}>
            {(close) => (
              <>
                <MenuItem
                  icon={<Pin size={15} strokeWidth={2} />}
                  label="מטלה להגשה"
                  hint="התלמידים יגישו תשובה או קישור"
                  checked={li.isAssignment}
                  onSelect={() => {
                    onChange({ isAssignment: !li.isAssignment });
                    close();
                  }}
                />
                <MenuItem
                  icon={<Scissors size={15} strokeWidth={2} />}
                  label="מפגש חדש מכאן"
                  hint="פיצול השיעור: קו מפריד לפני הפריט הזה"
                  checked={Boolean(li.sessionBreak)}
                  onSelect={() => {
                    onChange({ sessionBreak: !li.sessionBreak });
                    close();
                  }}
                />
                <MenuItem
                  icon={<Info size={15} strokeWidth={2} />}
                  label="תצוגה מקדימה"
                  onSelect={() => {
                    close();
                    onPreview();
                  }}
                />
                <MenuItem
                  icon={<ExternalLink size={15} strokeWidth={2} />}
                  label="פתיחה בלשונית"
                  onSelect={() => {
                    close();
                    window.open(li.item.url, "_blank", "noopener,noreferrer");
                  }}
                />
                <MenuDivider />
                <MenuItem
                  icon={<X size={15} strokeWidth={2} />}
                  label="הסרה מהשיעור"
                  danger
                  onSelect={() => {
                    close();
                    onDelete();
                  }}
                />
              </>
            )}
          </Menu>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PickPill label="שלב" value={li.phase} clearLabel="ללא שלב" options={PHASES.map((p) => ({ key: p, label: p }))} onPick={(key) => onChange({ phase: key })} />
          <MinutesField key={minutesOf(li.duration)} value={minutesOf(li.duration)} onSave={(m) => onChange({ duration: m ? String(m) : null })} />
        </div>
        {/* פתק הערה: צהוב ומזמין, עם רעיון שונה לכל פריט */}
        <label className="relative block rounded-2xl bg-[#fff8c9] p-2.5 shadow-sm ring-1 ring-[#f0e08a] transition focus-within:ring-2 focus-within:ring-[#e6c93d]">
          <span className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#8a6d00]">
            <Lightbulb size={13} strokeWidth={2} /> איך אשתמש בזה בשיעור?
          </span>
          <textarea
            rows={2}
            value={note}
            placeholder={prompt}
            className="block w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-[#8a6d00]/50"
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== li.note && onChange({ note })}
          />
        </label>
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
  footer,
  types,
  onType,
  onRename,
}: {
  onRename: (title: string) => void;
  types: TypeOpt[];
  onType: (itemId: number, type: string) => void;
  footer?: React.ReactNode;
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
  const all = lesson.items;
  const sess = sessionsOf(all);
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
      className={`flex flex-col gap-4 rounded-3xl p-2 transition ${dropTarget ? "ring-4 ring-blue/30" : ""}`}
      aria-label={`תצוגה מורחבת: ${lesson.title}`}
    >
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="min-w-0 flex-1 text-2xl font-extrabold">
          <input
            key={`${lesson.id}-${lesson.title}`}
            defaultValue={lesson.title}
            aria-label="שם השיעור"
            data-tip="לחיצה לעריכת שם השיעור"
            className="w-full rounded-xl bg-transparent px-2 py-1 -mx-2 outline-none transition hover:bg-white/70 focus:bg-white focus:ring-2 focus:ring-blue/30"
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.currentTarget.value = lesson.title;
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const v = e.currentTarget.value.trim();
              if (v && v !== lesson.title) onRename(v);
              else e.currentTarget.value = lesson.title;
            }}
          />
        </h2>
        {items.length > 0 && (
          <button className="btn btn-ghost" onClick={onPresent}>
            <MonitorPlay size={16} strokeWidth={2} /> הצגה בכיתה
          </button>
        )}
        <button className="btn-icon !border !border-line !bg-white !p-2" data-tip="חזרה לתצוגת הרצף" aria-label="חזרה לתצוגת הרצף" onClick={onClose}>
          <Minimize size={16} strokeWidth={2} />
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
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
            {segments.map((s) => (
              <span key={s.p} style={{ width: `${(s.m / total) * 100}%`, background: BAR[s.p] ?? BAR["ללא שלב"] }} data-tip={`${s.p}: ${s.m} דק׳`} />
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

      <SortableContext items={all.map((li) => `li-${li.id}`)} strategy={rectSortingStrategy}>
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(17rem,1fr))]">
          {sess.has && <SessionDivider n={1} minutes={sess.minutes[0]} className="col-span-full" />}
          {all.map((li) => (
            <Fragment key={li.id}>
              {sess.starts.has(li.id) && <SessionDivider n={sess.starts.get(li.id)!} minutes={sess.minutes[sess.starts.get(li.id)! - 1]} className="col-span-full" onRemove={() => onItemChange(li.id, { sessionBreak: false })} />}
              {li.item.kind === "note" ? (
                <NoteStrip li={li} onDelete={() => onItemDelete(li.id)} />
              ) : (
                <Card li={li} types={types} onType={(t) => onType(li.itemId, t)} onChange={(p) => onItemChange(li.id, p)} onDelete={() => onItemDelete(li.id)} onPreview={() => onPreview(li.id)} />
              )}
            </Fragment>
          ))}
        </div>
        <datalist id="lesson-minutes">
          {[2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 45, 60].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </SortableContext>
      {all.length === 0 && <p className="py-8 text-center text-muted">השיעור ריק. גוררים לכאן פריטים מהמאגר שלמטה.</p>}
      {footer && <div className="w-[min(20rem,100%)] self-end">{footer}</div>}
    </div>
  );
}

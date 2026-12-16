"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CloudOff, ExternalLink, Eye, Frown, LifeBuoy, Meh, MessageSquareText, Pin, ShieldCheck, Smile, ClipboardList, Layers, PanelRightClose, PanelRightOpen, PenLine, Link2, Star, StickyNote } from "lucide-react";
import { TYPE_META, typeOf } from "./content-types";
import { RichText } from "./rich-text";
import { useActivityTracker } from "./activity-tracker";
import FunBubble from "./FunBubble";

type Submission = { answer: string; link: string | null; rating: number | null; needsHelp: boolean; helpNote?: string; helpResolved?: boolean; feedback: string; updatedAt: string };
type ViewItem = {
  id: number;
  title: string;
  imageUrl: string | null;
  contentType: string | null;
  kind: string;
  url: string;
  phase: string | null;
  isAssignment: boolean;
  instructions?: string;
  featured: boolean;
  seen: boolean;
  note: string;
  stars: number | null;
  submission: Submission | null;
};
type ViewLesson = {
  id: number;
  number: number;
  title: string;
  topicId: number | null;
  openedAt: string | null;
  goals: string;
  recap: string;
  boards: Array<{ id: number; image: string; caption: string }>;
  items: ViewItem[];
};
type View = {
  viewer: { kind: "student"; nickname: string } | { kind: "teacher" };
  group: { id: number; name: string; subjectName: string | null };
  topics: Array<{ id: number; name: string; color: string }>;
  lessons: ViewLesson[];
};

const lines = (text: string) =>
  text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

const RATINGS = [
  { value: 1, label: "היה קל", icon: Smile, on: "border-green-600 bg-green-600/10 text-green-700", off: "text-muted hover:border-green-600 hover:text-green-700" },
  { value: 2, label: "היה בסדר", icon: Meh, on: "border-amber-500 bg-amber-400/15 text-amber-700", off: "text-muted hover:border-amber-500 hover:text-amber-700" },
  { value: 3, label: "היה קשה", icon: Frown, on: "border-coral bg-coral/10 text-coral", off: "text-muted hover:border-coral hover:text-coral" },
] as const;

/* ---------- טבעת התקדמות ---------- */

function Ring({ done, total, color }: { done: number; total: number; color: string }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const part = total ? done / total : 0;
  return (
    <div className="relative h-16 w-16 shrink-0" role="img" aria-label={`הוגשו ${done} מתוך ${total} מטלות`}>
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="7" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * part} ${c}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-extrabold tabular-nums">
        {done}/{total}
      </span>
    </div>
  );
}

/* ---------- כרטיס פריט ---------- */

function ItemCard({ item, index, big, onOpen, onSeen }: { item: ViewItem; index: number; big: boolean; onOpen: () => void; onSeen: ((seen: boolean) => void) | null }) {
  const type = typeOf(item);
  const { icon: Icon, color } = TYPE_META[type];
  const sub = item.submission;
  return (
    <div className={`rz-rise relative flex ${big ? "sm:col-span-2 sm:row-span-2" : ""}`} style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
    <button
      type="button"
      onClick={onOpen}
      className={`group/card relative flex w-full flex-col overflow-hidden rounded-3xl border bg-white text-start shadow-sm transition hover:-translate-y-1 hover:shadow-xl ${
        item.seen ? "opacity-70 hover:opacity-100" : ""
      } ${item.isAssignment ? "border-orange/60" : "border-line"}`}
    >
      <div className={`relative w-full bg-blue-soft ${big ? "aspect-[16/9] sm:flex-1 sm:aspect-auto sm:min-h-64" : "aspect-[16/10]"}`}>
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover/card:scale-105" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center" style={{ background: `${color}1a`, color }}>
            <Icon size={big ? 72 : 44} strokeWidth={2} />
          </div>
        )}
        <span className="absolute top-3 start-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-white shadow-md" style={{ background: color }}>
          <Icon size={16} strokeWidth={2} /> {type}
        </span>
        {item.isAssignment && (
          <span
            className={`absolute top-3 end-3 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium shadow-md ${
              sub ? "bg-green-600 text-white" : "bg-white text-orange"
            }`}
          >
            {sub ? <Check size={15} strokeWidth={2} /> : <Pin size={15} strokeWidth={2} />}
            {sub ? "הוגש" : "מטלה"}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 p-4">
        <p className={`font-bold leading-snug line-clamp-2 ${big ? "text-xl" : ""}`}>{item.title}</p>
        <p className="flex items-center gap-2 text-sm text-muted">
          {item.phase}
          {item.stars != null && (
            <span className="inline-flex items-center gap-0.5 text-amber-600" title="הדירוג שלי">
              <Star size={14} strokeWidth={2} className="fill-amber-400" /> {item.stars}
            </span>
          )}
          {item.note && (
            <span className="inline-flex items-center gap-1 text-amber-600" title="יש לי פתק">
              <StickyNote size={14} strokeWidth={2} />
            </span>
          )}
          {sub?.feedback && (
            <span className="inline-flex items-center gap-1 text-blue-dark">
              <MessageSquareText size={14} strokeWidth={2} /> יש משוב מהמורה
            </span>
          )}
        </p>
      </div>
    </button>
    {onSeen && (
      // סימון פרטי "כבר צפיתי". כפתור נפרד ליד הכרטיס, כדי שלא יפתח אותו.
      <button
        type="button"
        onClick={() => onSeen(!item.seen)}
        aria-pressed={item.seen}
        aria-label={item.seen ? "ביטול הסימון: כבר צפיתי" : "סימון: כבר צפיתי"}
        title={item.seen ? "ראיתי. לחצו לביטול" : "סימון שכבר צפיתי בפריט"}
        className={`absolute bottom-3 end-3 flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-md transition hover:scale-110 ${
          item.seen ? "border-green-600 bg-green-600 text-white" : "border-line bg-white text-muted hover:border-green-600 hover:text-green-600"
        }`}
      >
        <Check size={18} strokeWidth={2} />
      </button>
    )}
    </div>
  );
}

/* ---------- פתק פרטי ליד פריט ---------- */

// הערה לעצמי ודירוג בכוכבים. נשמר אוטומטית, פרטי לתלמיד, והמורה לא רואה.
function StickyPad({ item, onNote }: { item: ViewItem; onNote: (note: string, stars: number | null) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(item.note);
  const [stars, setStars] = useState<number | null>(item.stars);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const latest = useRef({ note, stars, dirty: false });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(
    async (keepalive = false) => {
      const { note: n, stars: s } = latest.current;
      latest.current.dirty = false;
      setStatus("saving");
      try {
        const res = await fetch("/api/student/notes", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lessonItemId: item.id, note: n, stars: s }),
          keepalive,
        });
        if (!res.ok) throw new Error();
        onNote(n.trim(), s);
        setStatus("saved");
      } catch {
        latest.current.dirty = true;
        setStatus("error");
      }
    },
    [item.id, onNote],
  );

  function change(n: string, s: number | null) {
    setNote(n);
    setStars(s);
    latest.current = { note: n, stars: s, dirty: true };
    setStatus("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 700);
  }

  // סגירת הפריט או הפתק לא מאבדת מה שנכתב ברגע האחרון.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (latest.current.dirty) void flush(true);
    },
    [flush],
  );

  const has = Boolean(note.trim()) || stars != null;
  return (
    <div className="relative">
      <button
        type="button"
        className={`inline-flex items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-bold transition ${
          open || has ? "border-amber-400 bg-amber-100 text-amber-800" : "border-line bg-white text-muted hover:border-amber-400 hover:text-amber-700"
        }`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title="פתק פרטי: הערה לעצמי ודירוג"
      >
        <StickyNote size={17} strokeWidth={2} /> הפתק שלי
        {stars != null && (
          <span className="inline-flex items-center gap-0.5">
            <Star size={13} strokeWidth={2} className="fill-amber-400 text-amber-500" /> {stars}
          </span>
        )}
      </button>
      {open && (
        <div className="rz-pop absolute end-0 top-full z-30 mt-3 w-80 max-w-[calc(100vw-2rem)] -rotate-1 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xl">
          <div className="mb-2 flex items-center gap-2">
            <StickyNote size={18} strokeWidth={2} className="text-amber-600" />
            <span className="flex-1 font-extrabold">הפתק שלי</span>
            <span className="text-xs text-amber-800/80">רק אני רואה אותו</span>
          </div>
          <div className="mb-2.5 flex items-center gap-1" role="group" aria-label="דירוג הפריט">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n} כוכבים`}
                aria-pressed={stars === n}
                className="rounded-full p-0.5 transition hover:scale-125"
                onClick={() => change(note, stars === n ? null : n)}
              >
                <Star size={24} strokeWidth={2} className={stars != null && n <= stars ? "fill-amber-400 text-amber-500" : "text-amber-300"} />
              </button>
            ))}
            <span className="ms-2 text-xs text-amber-800/80">{stars ? ["", "לא בשבילי", "בסדר", "טוב", "אהבתי", "מעולה"][stars] : "כמה אהבתי?"}</span>
          </div>
          <textarea
            className="block min-h-28 w-full resize-y rounded-xl border border-amber-200 bg-white/70 px-3 py-2 text-sm outline-none focus:border-amber-400 focus:bg-white"
            placeholder="מה חשוב לזכור? שאלה לעצמי? משהו שהפתיע אותי?"
            value={note}
            maxLength={2000}
            onChange={(e) => change(e.target.value, stars)}
            autoFocus
          />
          <p className="mt-1.5 h-4 text-xs text-amber-800/80" role="status">
            {status === "saving" ? "שומרים…" : status === "saved" ? "נשמר" : status === "error" ? "לא נשמר. ננסה שוב בשינוי הבא" : ""}
          </p>
        </div>
      )}
    </div>
  );
}

/* ---------- צפייה בפריט והגשה ---------- */

function Viewer({
  item,
  isTeacher,
  onClose,
  onSaved,
  onNote,
}: {
  item: ViewItem;
  isTeacher: boolean;
  onClose: () => void;
  onSaved: (sub: Submission | null) => void;
  onNote: (note: string, stars: number | null) => void;
}) {
  const type = typeOf(item);
  const { icon: Icon, color } = TYPE_META[type];
  const isImage = item.kind === "image";
  // פעילות HTML שהמורה הדביקה: מוצגת תמיד בתוך הדף, בארגז חול, והעבודה בה נמדדת ונשמרת למורה.
  const isHtml = item.kind === "html";
  const frame = useRef<HTMLIFrameElement | null>(null);
  const tracking = useActivityTracker(frame, item.id, isHtml && !isTeacher);
  // undefined = עדיין בודקים אם אפשר להציג בתוך הדף, null = אי אפשר.
  const [embedUrl, setEmbedUrl] = useState<string | null | undefined>(isImage ? null : isHtml ? item.url : undefined);
  const [answer, setAnswer] = useState(item.submission?.answer ?? "");
  const [link, setLink] = useState(item.submission?.link ?? "");
  const [rating, setRating] = useState<number | null>(item.submission?.rating ?? null);
  const [needsHelp, setNeedsHelp] = useState(item.submission?.needsHelp ?? false);
  const [helpNote, setHelpNote] = useState(item.submission?.helpNote ?? "");
  // המורה סימנה שהבקשה טופלה. נשאר כך עד שהתלמיד משנה את הבקשה או מבקש שוב.
  const [helpResolved, setHelpResolved] = useState(item.submission?.helpResolved ?? false);
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const [error, setError] = useState("");
  // הפאנל אפשר לקפל כדי לראות את התוכן בגדול, ואפשר להחזיר בלחיצה.
  const [panelOpen, setPanelOpen] = useState(true);

  useEffect(() => {
    if (isImage || isHtml) return;
    let stale = false;
    const path = isTeacher ? `/api/embed?url=${encodeURIComponent(item.url)}` : `/api/student/items/${item.id}/embed`;
    fetch(path)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { embedUrl?: string | null } | null) => !stale && setEmbedUrl(d?.embedUrl ?? null))
      .catch(() => !stale && setEmbedUrl(null));
    return () => {
      stale = true;
    };
  }, [item.id, item.url, isImage, isHtml, isTeacher]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function send(remove: boolean, reopenHelp = false) {
    setState("busy");
    setError("");
    try {
      const res = await fetch("/api/student/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(remove ? { lessonItemId: item.id, remove: true } : { lessonItemId: item.id, answer, link: link.trim() || null, rating, needsHelp, helpNote: needsHelp ? helpNote : "", reopenHelp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "ההגשה לא נשמרה");
      onSaved(
        remove
          ? null
          : {
              answer: answer.trim(),
              link: link.trim() || null,
              rating,
              needsHelp,
              helpNote: needsHelp ? helpNote.trim() : "",
              // שינוי בטקסט או בקשה חוזרת פותחים את הבקשה מחדש, כמו בשרת.
              helpResolved: needsHelp && !reopenHelp && helpResolved && helpNote.trim() === (item.submission?.helpNote ?? ""),
              feedback: item.submission?.feedback ?? "",
              updatedAt: new Date().toISOString(),
            },
      );
      if (reopenHelp || helpNote.trim() !== (item.submission?.helpNote ?? "")) setHelpResolved(false);
      setState(remove ? "idle" : "saved");
      if (remove) {
        setAnswer("");
        setLink("");
        setRating(null);
        setNeedsHelp(false);
        setHelpNote("");
        setHelpResolved(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "ההגשה לא נשמרה");
      setState("idle");
    }
  }

  return (
    <div className="rz-pop fixed inset-0 z-[100] flex flex-col bg-page" role="dialog" aria-label={item.title}>
      <div className="relative z-20 flex items-center gap-3 border-b border-line bg-white px-4 py-2.5">
        <button
          type="button"
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-base font-bold text-white shadow-sm transition hover:brightness-125"
          onClick={onClose}
          data-tip="חזרה לשיעור (Esc)"
          data-tip-pos="below"
        >
          <ArrowRight size={18} strokeWidth={2} /> חזרה לשיעור
        </button>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white" style={{ background: color }}>
          <Icon size={18} strokeWidth={2} />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-lg font-extrabold">{item.title}</h2>
        {isHtml ? (
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${tracking === "offline" ? "bg-coral/10 text-coral" : "bg-green-600/10 text-green-800"}`}
            role="status"
            data-tip={
              isTeacher
                ? "אצל התלמידים נמדדים כאן זמן העבודה והתשובות. בתצוגה מקדימה שום דבר לא נשמר"
                : tracking === "offline"
                  ? "אין חיבור כרגע. העבודה תישלח כשהחיבור יחזור"
                  : "המורה רואה כמה זמן עבדת ומה ענית בפעילות הזו"
            }
            data-tip-pos="below"
          >
            {tracking === "offline" ? <CloudOff size={15} strokeWidth={2} /> : <ShieldCheck size={15} strokeWidth={2} />}
            {isTeacher ? "תצוגה מקדימה" : tracking === "offline" ? "אין חיבור" : "העבודה נשמרת למורה"}
          </span>
        ) : (
          <a className="btn btn-ghost" href={item.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} strokeWidth={2} /> פתיחה בלשונית
          </a>
        )}
        {!isTeacher && <StickyPad item={item} onNote={onNote} />}
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative order-1 min-h-[45vh] flex-1 bg-white lg:order-2">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.url} alt={item.title} className="absolute inset-0 h-full w-full object-contain" />
          ) : embedUrl ? (
            <iframe
              ref={frame}
              className="absolute inset-0 h-full w-full"
              src={embedUrl}
              title={item.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
              allowFullScreen
              // התוכן המוטמע לא רשאי להחליף את הדף. קוד שהמורה הדביקה רץ בלי allow-same-origin: אין לו גישה לעוגיות ולנתוני האתר.
              sandbox={
                isHtml
                  ? "allow-scripts allow-forms allow-modals allow-pointer-lock allow-popups allow-downloads"
                  : "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-downloads"
              }
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
              {item.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt="" className="max-h-[45vh] max-w-full rounded-3xl border border-line object-contain" />
              )}
              {embedUrl === undefined ? (
                <p className="text-muted">טוענים…</p>
              ) : (
                <>
                  <p className="text-muted">הפריט הזה נפתח בלשונית נפרדת.</p>
                  <a className="btn btn-primary !px-6 !py-3 text-lg" href={item.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={20} strokeWidth={2} /> פתיחה
                  </a>
                </>
              )}
            </div>
          )}
        </div>

        {item.isAssignment && !panelOpen && (
          <aside className="order-2 flex shrink-0 items-center justify-center border-t border-line bg-gradient-to-b from-orange/15 to-white p-2 lg:order-1 lg:w-16 lg:border-e lg:border-t-0 lg:py-4 lg:items-start">
            <button
              type="button"
              className="flex items-center gap-2 rounded-full bg-orange px-4 py-2 text-sm font-bold text-white shadow-md transition hover:brightness-105 lg:flex-col lg:px-2.5 lg:py-4"
              onClick={() => setPanelOpen(true)}
              aria-label="פתיחת המטלה שלי"
              data-tip="פתיחת המטלה וההגשה"
              data-tip-pos="below"
            >
              <PanelRightOpen size={20} strokeWidth={2} />
              <span className="lg:[writing-mode:vertical-rl]">המטלה שלי</span>
              {item.submission && <Check size={16} strokeWidth={2} className="rounded-full bg-white/30 p-0.5" />}
            </button>
          </aside>
        )}
        {item.isAssignment && panelOpen && (
          <aside className="order-2 flex w-full shrink-0 flex-col gap-3.5 overflow-y-auto border-t border-line bg-gradient-to-b from-orange/10 via-white to-blue-soft/70 p-5 lg:order-1 lg:w-96 lg:border-e lg:border-t-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange text-white shadow-sm">
                <Pin size={20} strokeWidth={2} />
              </span>
              <h3 className="flex-1 text-xl font-extrabold">המטלה שלי</h3>
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-muted transition hover:border-orange hover:text-orange"
                onClick={() => setPanelOpen(false)}
                aria-label="קיפול הפאנל"
                data-tip="קיפול הפאנל, כדי לראות את התוכן בגדול"
                data-tip-pos="below"
              >
                <PanelRightClose size={18} strokeWidth={2} />
              </button>
            </div>

            {item.instructions?.trim() && (
              <div className="rounded-3xl border border-orange/30 bg-white p-4 shadow-sm">
                <p className="mb-2 flex items-center gap-2 text-sm font-bold text-orange">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-orange/15">
                    <ClipboardList size={15} strokeWidth={2} />
                  </span>
                  מה לעשות
                </p>
                <RichText text={item.instructions} />
              </div>
            )}

            {item.submission?.feedback && (
              <div className="rounded-3xl border border-blue/30 bg-white p-4 shadow-sm">
                <p className="mb-2 flex items-center gap-2 text-sm font-bold text-blue-dark">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-soft">
                    <MessageSquareText size={15} strokeWidth={2} />
                  </span>
                  משוב מהמורה
                </p>
                <p className="whitespace-pre-wrap text-sm">{item.submission.feedback}</p>
              </div>
            )}

            <label className="flex flex-col gap-1.5 rounded-3xl border border-line bg-white p-4 text-sm shadow-sm">
              <span className="flex items-center gap-2 font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-soft text-blue-dark">
                  <PenLine size={15} strokeWidth={2} />
                </span>
                התשובה שלי
              </span>
              <textarea
                className="block min-h-32 w-full resize-y rounded-2xl border border-line bg-page/60 px-3 py-2 outline-none transition focus:border-blue focus:bg-white"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                maxLength={4000}
                placeholder="מה למדתי, מה עשיתי, או תשובה לשאלה"
                disabled={isTeacher}
              />
            </label>
            <label className="flex flex-col gap-1.5 rounded-3xl border border-line bg-white p-4 text-sm shadow-sm">
              <span className="flex items-center gap-2 font-bold" data-tip="למשל קישור למסמך, למצגת או לתוצר שהכנתם">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-green-600/15 text-green-700">
                  <Link2 size={15} strokeWidth={2} />
                </span>
                קישור לעבודה שלי
              </span>
              <input className="field" dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" maxLength={500} disabled={isTeacher} />
            </label>

            <div className="flex flex-col gap-2 rounded-3xl border border-line bg-white p-4 text-sm shadow-sm">
              <span className="flex items-center gap-2 font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400/20 text-amber-600">
                  <Star size={15} strokeWidth={2} />
                </span>
                איך היה לי?
              </span>
              <div className="flex gap-2" role="group" aria-label="איך היה לי">
                {RATINGS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    className={`flex flex-1 flex-col items-center gap-1 rounded-2xl border-2 px-2 py-2.5 text-xs font-medium transition ${
                      rating === r.value ? `${r.on} shadow-sm` : `border-line bg-white ${r.off}`
                    }`}
                    aria-pressed={rating === r.value}
                    disabled={isTeacher}
                    onClick={() => setRating(rating === r.value ? null : r.value)}
                  >
                    <r.icon size={26} strokeWidth={2} />
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className={`inline-flex items-center justify-center gap-2 rounded-full border-2 px-4 py-2.5 text-sm font-medium transition ${
                needsHelp ? "border-coral bg-coral/10 text-coral" : "border-line bg-white text-muted hover:border-coral hover:text-coral"
              }`}
              aria-pressed={needsHelp}
              disabled={isTeacher}
              onClick={() => setNeedsHelp((v) => !v)}
            >
              <LifeBuoy size={17} strokeWidth={2} />
              {needsHelp ? "ביקשתי עזרה מהמורה" : "אני צריך/ה עזרה"}
            </button>

            {needsHelp && (
              <div className="flex flex-col gap-1.5">
                {helpResolved && !isTeacher && (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-green-600/10 px-3 py-2 text-sm text-green-800" role="status">
                    <Check size={15} strokeWidth={2} /> המורה סימנה שהעניין טופל.
                    <button type="button" className="ms-auto rounded-full border border-green-700/40 px-3 py-0.5 text-xs font-medium transition hover:bg-green-600/10" disabled={state === "busy"} onClick={() => send(false, true)}>
                      עדיין צריך/ה עזרה
                    </button>
                  </div>
                )}
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">איזו עזרה צריך?</span>
                  <textarea
                    className="block min-h-16 w-full resize-y rounded-2xl border border-line bg-page/60 px-3 py-2 outline-none focus:border-coral"
                    value={helpNote}
                    onChange={(e) => setHelpNote(e.target.value)}
                    maxLength={500}
                    placeholder="למשל: לא הבנתי את שאלה 2, או הקישור לא נפתח אצלי"
                    disabled={isTeacher}
                  />
                </label>
                <p className="text-xs text-muted">הבקשה נשלחת למורה עם ההגשה, כשלוחצים על &quot;הגשה&quot; או &quot;עדכון ההגשה&quot;.</p>
              </div>
            )}

            {error && (
              <p className="text-sm text-coral" role="alert">
                {error}
              </p>
            )}
            {isTeacher ? (
              <p className="text-xs text-muted">תצוגה מקדימה: כך נראה טופס ההגשה לתלמידים.</p>
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" className="btn btn-primary !bg-green-600 !px-6 !py-2.5 text-base shadow-md hover:!bg-green-700" disabled={state === "busy"} onClick={() => send(false)}>
                  <Check size={16} strokeWidth={2} />
                  {state === "busy" ? "שומרים…" : item.submission ? "עדכון ההגשה" : "הגשה"}
                </button>
                {state === "saved" && (
                  <span className="text-sm text-green-700" role="status">
                    נשמר
                  </span>
                )}
                {item.submission && (
                  <button type="button" className="ms-auto text-xs text-muted underline" disabled={state === "busy"} onClick={() => send(true)}>
                    ביטול ההגשה
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

/* ---------- דף הקבוצה ---------- */

export default function StudentGroup({ groupId }: { groupId: number }) {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [openItem, setOpenItem] = useState<number | null>(null);
  // ניווט אופקי בסרגל השיעורים: חצים שמופיעים רק לכיוון שיש בו עוד שיעורים.
  const strip = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState({ before: false, after: false });

  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    // בכיוון ימין-לשמאל scrollLeft שלילי: 0 הוא תחילת הסרגל (ימין).
    const pos = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setMore({ before: pos > 2, after: pos < max - 2 });
  }, []);

  function scrollStrip(dir: 1 | -1) {
    const el = strip.current;
    if (!el) return;
    // dir 1 = הלאה (שמאלה), dir -1 = אחורה (ימינה).
    el.scrollBy({ left: -dir * Math.max(180, el.clientWidth * 0.75), behavior: "smooth" });
  }

  useEffect(() => {
    let stale = false;
    fetch(`/api/student/groups/${groupId}`)
      .then(async (r) => {
        if (r.status === 401) {
          window.location.href = "/s";
          return null;
        }
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error ?? "לא הצלחנו לטעון את הקבוצה");
        return data as View;
      })
      .then((d) => !stale && d && setView(d))
      .catch((e) => !stale && setError(e instanceof Error ? e.message : "שגיאה"));
    return () => {
      stale = true;
    };
  }, [groupId]);

  const lessonCount = view?.lessons.length ?? 0;
  useEffect(() => {
    // הסרגל נמדד אחרי שהשיעורים נטענו ובכל שינוי גודל.
    const el = strip.current;
    if (!el) return;
    const frame = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [lessonCount, measure]);

  // בסרגל השיעורים הסדר הוא סדר הלימוד (הישן מימין), והשיעור האחרון שנפתח נבחר כברירת מחדל.
  const ordered = useMemo(() => (view ? [...view.lessons].reverse() : []), [view]);
  const lesson = view ? (view.lessons.find((l) => l.id === selected) ?? view.lessons[0] ?? null) : null;
  // נושאים לפי סדר הלימוד (הישן מימין). רק הנושא של השיעור הנבחר מוצג בשיעוריו; השאר מתכווצים לריבוע אחד שנפתח בלחיצה.
  const topicRuns = useMemo(() => {
    if (!view) return [];
    // סדר הרצף: הנושאים לפי מיקומם ברצף (הראשון מימין), והשיעורים בכל נושא לפי מספרם. לא לפי מועד הפתיחה.
    const runs: Array<{ key: string; topicId: number | null; lessons: ViewLesson[] }> = view.topics
      .map((t) => ({ key: String(t.id), topicId: t.id as number | null, lessons: view.lessons.filter((l) => l.topicId === t.id).sort((a, b) => a.number - b.number) }))
      .filter((r) => r.lessons.length > 0);
    const rest = view.lessons.filter((l) => l.topicId == null || !view.topics.some((t) => t.id === l.topicId));
    if (rest.length > 0) runs.push({ key: "none", topicId: null, lessons: rest.sort((a, b) => a.number - b.number) });
    return runs;
  }, [view]);
  const activeKey = String(lesson?.topicId ?? "none");

  // תנועה חלקה בסרגל כשנפתח נושא אחר: הנושא שנסגר מתקפל לתיקייה, והנושא שנפתח מחליק החוצה מהתיקייה שלו,
  // והשאר זזים למקומם החדש. הכיוון נקבע לפי המיקום האמיתי, ולכן עובד לשני הצדדים. הצילום נעשה רגע לפני הלחיצה.
  const flipRef = useRef<Map<string, { left: number; run: string }> | null>(null);
  function snapshotStrip() {
    const m = new Map<string, { left: number; run: string }>();
    strip.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => m.set(el.dataset.flip!, { left: el.getBoundingClientRect().left, run: el.dataset.run ?? "" }));
    flipRef.current = m;
  }
  useLayoutEffect(() => {
    const prev = flipRef.current;
    flipRef.current = null;
    const root = strip.current;
    if (!prev || !root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0;
    root.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => {
      const key = el.dataset.flip!;
      const run = el.dataset.run ?? "";
      const now = el.getBoundingClientRect().left;
      const was = prev.get(key);
      const opts = { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards" as FillMode };
      if (was) {
        const dx = was.left - now;
        if (Math.abs(dx) > 1) el.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], opts);
      } else if (key.startsWith("l:")) {
        // שיעור שנחשף: יוצא ממקום התיקייה שלו.
        const from = prev.get(`f:${run}`);
        const dx = from ? from.left - now : 0;
        el.animate([{ opacity: 0, transform: `translateX(${dx}px) scale(0.6)` }, { opacity: 1, transform: "none" }], { ...opts, delay: n++ * 45 });
      } else if (key.startsWith("f:")) {
        // תיקייה שנוצרה: צומחת ממקום השיעור הראשון שלה, כאילו השיעורים נאספו אליה.
        const first = [...prev.entries()].find(([k, v]) => k.startsWith("l:") && v.run === run)?.[1];
        const dx = first ? first.left - now : 0;
        el.animate([{ opacity: 0.2, transform: `translateX(${dx}px) scale(0.7)` }, { opacity: 1, transform: "none" }], opts);
      }
    });
  }, [activeKey]);

  if (error && !view) return <p className="p-10 text-coral">{error}</p>;
  if (!view) return <p className="p-10 text-muted">טוענים…</p>;

  const isTeacher = view.viewer.kind === "teacher";
  const topicOf = (id: number | null) => view.topics.find((t) => t.id === id);
  const color = topicOf(lesson?.topicId ?? null)?.color ?? "var(--blue)";
  const allTasks = view.lessons.flatMap((l) => l.items.filter((i) => i.isAssignment));
  const doneTasks = allTasks.filter((i) => i.submission).length;
  const viewing = lesson?.items.find((i) => i.id === openItem) ?? null;

  function patchSubmission(lessonId: number, itemId: number, sub: Submission | null) {
    setView((prev) =>
      prev
        ? {
            ...prev,
            lessons: prev.lessons.map((l) => (l.id === lessonId ? { ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, submission: sub } : i)) } : l)),
          }
        : prev,
    );
  }

  function patchNote(lessonId: number, itemId: number, note: string, stars: number | null) {
    setView((prev) =>
      prev
        ? { ...prev, lessons: prev.lessons.map((l) => (l.id === lessonId ? { ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, note, stars } : i)) } : l)) }
        : prev,
    );
  }

  // אופטימי: הסימון מופיע מיד, ונחזר אם השמירה נכשלה.
  function markSeen(lessonId: number, itemId: number, seen: boolean) {
    const set = (value: boolean) =>
      setView((prev) =>
        prev ? { ...prev, lessons: prev.lessons.map((l) => (l.id === lessonId ? { ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, seen: value } : i)) } : l)) } : prev,
      );
    set(seen);
    fetch("/api/student/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lessonItemId: itemId, seen }) })
      .then((r) => !r.ok && set(!seen))
      .catch(() => set(!seen));
  }

  return (
    <main className="pb-12">
      {!isTeacher && !viewing && <FunBubble afterMs={90000} />}
      {isTeacher && (
        <p className="flex items-center gap-2 bg-blue-soft px-5 py-2 text-sm text-blue-dark" role="status">
          <Eye size={16} strokeWidth={2} />
          תצוגת תלמיד: כך התלמידים רואים את הקבוצה. מוצגים רק שיעורים שפתחת.
          <a href={`/g/${view.group.id}`} className="ms-auto inline-flex items-center gap-1 font-medium underline">
            <ArrowRight size={14} strokeWidth={2} /> חזרה לרצף
          </a>
        </p>
      )}

      {/* כותרת בצבע הנושא של השיעור הנבחר */}
      <header className="text-white transition-colors duration-300" style={{ background: color }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-6">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
            <p className="text-sm opacity-90">
              {[view.group.subjectName, view.viewer.kind === "student" ? `שלום, ${view.viewer.nickname}` : null].filter(Boolean).join(" · ")}
            </p>
            <h1 className="text-2xl font-extrabold leading-tight sm:truncate sm:text-4xl">{view.group.name}</h1>
          </div>
          {allTasks.length > 0 && (
            <div className="flex items-center gap-3">
              <Ring done={doneTasks} total={allTasks.length} color="#fff" />
              <span className="text-sm leading-tight">
                מטלות
                <br />
                שהוגשו
              </span>
            </div>
          )}
          {view.viewer.kind === "student" && (
            <a href="/s" className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-4 py-2 text-sm transition hover:bg-white/30">
              <ArrowRight size={16} strokeWidth={2} /> הקבוצות שלי
            </a>
          )}
        </div>

        {/* סרגל השיעורים: עיגול לכל שיעור שנפתח, בצבע הנושא שלו */}
        {ordered.length > 0 && (
          <div className="relative mx-auto max-w-6xl px-5 pb-5">
            {more.before && (
              <span className="absolute top-1/2 z-10 -translate-y-[60%]" style={{ right: "0.25rem" }}>
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-lg transition hover:scale-105"
                  aria-label="שיעורים קודמים"
                  data-tip="שיעורים קודמים"
                  onClick={() => scrollStrip(-1)}
                >
                  <ArrowRight size={20} strokeWidth={2} />
                </button>
              </span>
            )}
            {more.after && (
              <span className="absolute top-1/2 z-10 -translate-y-[60%]" style={{ left: "0.25rem" }}>
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-lg transition hover:scale-105"
                  aria-label="שיעורים הבאים"
                  data-tip="שיעורים הבאים"
                  data-tip-edge="left"
                  onClick={() => scrollStrip(1)}
                >
                  <ArrowLeft size={20} strokeWidth={2} />
                </button>
              </span>
            )}
            <div ref={strip} onScroll={measure} className="overflow-x-auto pt-4 no-scrollbar">
            <ol className="flex w-max items-stretch gap-2">
              {topicRuns.map((run) => {
                const topic = topicOf(run.topicId);
                if (run.key !== activeKey) {
                  // נושא מכווץ: ריבוע אחד עם שם הנושא, מספר השיעורים וכמה מטלות מחכות. לחיצה פותחת אותו ומכווצת את הנוכחי.
                  const tasksLeft = run.lessons.reduce((n, l) => n + l.items.filter((i) => i.isAssignment && !i.submission).length, 0);
                  // בפתיחת נושא מוצג השיעור הראשון שלו.
                  const first = run.lessons[0];
                  const tc = topic?.color ?? "var(--blue)";
                  return (
                    // נושא מכווץ נראה כמו ערימת דפים: שתי שכבות מציצות מאחור, כדי לאותת שזה מכיל שיעורים ולא שיעור בודד.
                    <li key={`f:${run.key}`} data-flip={`f:${run.key}`} data-run={run.key} className="relative mx-1.5 mt-2 self-stretch">
                      <span aria-hidden className="absolute inset-0 origin-bottom -rotate-[5deg] rounded-2xl bg-white/20 ring-1 ring-white/40" />
                      <span aria-hidden className="absolute inset-0 origin-bottom rotate-[4deg] rounded-2xl bg-white/25 ring-1 ring-white/40" />
                      <button
                        type="button"
                        onClick={(e) => {
                          snapshotStrip();
                          setSelected(first.id);
                          e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
                        }}
                        data-tip={`${topic?.name ?? "בלי נושא"}: לחצו לפתיחת הנושא`}
                        className="relative flex h-full w-32 flex-col gap-1.5 rounded-2xl bg-white/40 px-3 py-2.5 text-start shadow-sm ring-1 ring-white/50 transition hover:bg-white/55"
                      >
                        <span className="flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white ring-2 ring-white/70" style={{ background: tc }}>
                            <Layers size={15} strokeWidth={2} />
                          </span>
                          {tasksLeft > 0 && <span className="ms-auto rounded-full bg-white/25 px-2 py-0.5 text-[0.65rem] font-medium">{tasksLeft} להגשה</span>}
                        </span>
                        <span className="line-clamp-3 text-sm font-bold leading-snug">{topic?.name ?? "בלי נושא"}</span>
                      </button>
                    </li>
                  );
                }
                const tcA = topic?.color ?? "var(--blue)";
                return (
                  // הנושא הפתוח: מלבן כותרת צר מעל, ומתחתיו כרטיסי השיעורים הנמוכים יותר מהתיקיות.
                  <li key={`g:${run.key}`} className="flex flex-col gap-1.5 self-end">
                    <div data-flip={`f:${run.key}`} data-run={run.key} className="flex w-0 min-w-full items-center gap-2 rounded-xl bg-white/30 px-3 py-1.5 ring-1 ring-white/50" title={topic?.name ?? "בלי נושא"}>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white ring-2 ring-white/70" style={{ background: tcA }}>
                        <Layers size={14} strokeWidth={2} />
                      </span>
                      <span className="truncate text-sm font-extrabold">{topic?.name ?? "בלי נושא"}</span>
                    </div>
                    <ol className="flex items-stretch gap-2">
                {run.lessons.map((l) => {
                  const active = l.id === lesson?.id;
                  const tasks = l.items.filter((i) => i.isAssignment);
                  const left = tasks.filter((i) => !i.submission).length;
                  return (
                  <li key={l.id} data-flip={`l:${l.id}`} data-run={run.key}>
                    <button
                      type="button"
                      onClick={(e) => {
                        snapshotStrip();
                        setSelected(l.id);
                        // השיעור שנבחר מוצג במלואו גם אם היה חתוך בקצה הסרגל.
                        e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
                      }}
                      aria-current={active}
                      className={`flex h-full w-36 flex-col gap-1 rounded-xl px-3 py-2 text-start transition ${
                        active ? "bg-white text-ink shadow-lg" : "bg-white/15 hover:bg-white/25"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums text-white ring-2 ring-white/70"
                          style={{ background: topic?.color ?? "var(--blue)" }}
                        >
                          {l.number}
                        </span>
                        {left > 0 && (
                          <span className={`ms-auto rounded-full px-2 py-0.5 text-[0.65rem] font-medium ${active ? "bg-orange/15 text-orange" : "bg-white/25"}`}>
                            {left} להגשה
                          </span>
                        )}
                      </span>
                      <span className="line-clamp-2 text-sm font-bold leading-snug">{l.title}</span>
                    </button>
                  </li>
                );
                })}
                    </ol>
                  </li>
                );
              })}
            </ol>
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-6">
        {error && (
          <p className="text-sm text-coral" role="alert">
            {error}
          </p>
        )}

        {!lesson && (
          <p className="rounded-3xl border border-dashed border-line bg-white/60 p-10 text-center text-muted">
            {isTeacher ? "עדיין לא פתחת שיעורים לתלמידים. פותחים שיעור בכפתור העין שבראש השיעור." : "המורה עדיין לא פתחה שיעורים. חזרו לכאן אחרי השיעור הבא."}
          </p>
        )}

        {lesson && (
          <div key={lesson.id} className="rz-rise flex flex-col gap-6">
            <div className="flex flex-wrap items-end gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-2xl font-extrabold text-white tabular-nums" style={{ background: color }}>
                {lesson.number}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-3xl font-extrabold leading-tight">{lesson.title}</h2>
                <p className="text-sm text-muted">
                  {[topicOf(lesson.topicId)?.name, lesson.openedAt ? new Date(lesson.openedAt).toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" }) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>

            {lines(lesson.goals).length > 0 && (
              <section className="rounded-3xl p-5" style={{ background: `color-mix(in srgb, ${color} 12%, white)` }}>
                <h3 className="mb-2 text-lg font-extrabold">מה נלמד</h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {lines(lesson.goals).map((g, i) => (
                    <li key={i} className="flex items-start gap-2.5 rounded-2xl bg-white/80 px-3 py-2.5">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white tabular-nums" style={{ background: color }}>
                        {i + 1}
                      </span>
                      {g}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {lesson.items.length > 0 ? (
              <section className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {lesson.items.map((item, i) => (
                  // המורה בחרה פריט מובלט: הוא גדול וראשון. בלי בחירה, הראשון גדול כי הוא בדרך כלל לב השיעור.
                  <ItemCard
                    key={item.id}
                    index={i}
                    item={item}
                    big={lesson.items.length > 1 && (item.featured || (i === 0 && lesson.items.length > 2 && !lesson.items.some((x) => x.featured)))}
                    onOpen={() => setOpenItem(item.id)}
                    onSeen={isTeacher ? null : (seen) => markSeen(lesson.id, item.id, seen)}
                  />
                ))}
              </section>
            ) : (
              <p className="text-muted">אין פריטים בשיעור הזה.</p>
            )}

            {lesson.boards.length > 0 && (
              <section>
                <h3 className="mb-3 text-lg font-extrabold">הלוח מהשיעור</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {lesson.boards.map((b) => (
                    <a key={b.id} href={b.image} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-3xl border border-line bg-white shadow-sm transition hover:shadow-lg">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={b.image} alt={b.caption || "לוח מהשיעור"} className="w-full" />
                      {b.caption && <p className="px-4 py-2.5 text-sm text-muted">{b.caption}</p>}
                    </a>
                  ))}
                </div>
              </section>
            )}

            {lines(lesson.recap).length > 0 && (
              <section className="rounded-3xl border border-line bg-white p-5">
                <h3 className="mb-2 text-lg font-extrabold">מה למדנו</h3>
                <ul className="flex flex-col gap-2">
                  {lines(lesson.recap).map((g, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <Check size={18} strokeWidth={2} className="mt-0.5 shrink-0" style={{ color }} />
                      {g}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>

      {lesson && viewing && (
        <Viewer
          key={viewing.id}
          item={viewing}
          isTeacher={isTeacher}
          onClose={() => setOpenItem(null)}
          onSaved={(sub) => patchSubmission(lesson.id, viewing.id, sub)}
          onNote={(note, stars) => patchNote(lesson.id, viewing.id, note, stars)}
        />
      )}
    </main>
  );
}

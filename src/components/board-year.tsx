"use client";

import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp, X } from "lucide-react";
import {
  addDays,
  calendarFor,
  currentSchoolYear,
  dateLabel,
  dayDiff,
  hasOfficialCalendar,
  hebrewDate,
  hebrewYearLabel,
  monthBands,
  todayIso,
} from "@/lib/school-calendar";

type YTopic = { id: number; name: string; color: string; startDate: string | null; endDate: string | null };
type YEvent = { id: number; date: string; kind: "exam" | "cancel" | "other"; title: string };
type Drag = { id: number; mode: "start" | "end" | "move"; start: string; end: string; offset: number };
type EventForm = { date: string; kind: YEvent["kind"]; title: string; left: number; arrow: number };

const KINDS: Array<{ key: YEvent["kind"]; label: string; color: string }> = [
  { key: "exam", label: "מבחן", color: "var(--coral)" },
  { key: "cancel", label: "שיעור מתבטל", color: "var(--orange)" },
  { key: "other", label: "אחר", color: "var(--blue)" },
];
const kindColor = (k: string) => KINDS.find((x) => x.key === k)?.color ?? "var(--blue)";

async function call(path: string, method: string, body?: unknown) {
  const res = await fetch(path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error("שגיאה");
  return res.json();
}

const OPEN_KEY = "rezef-year-open";

// ציר שנתי: קו דק ושקט שנפתח לתצוגה מלאה בלחיצה. חודשים לסירוגין באפור ולבן, חגים וחופשות,
// "אנחנו כאן", תקופות הנושאים (גוררים את הקצוות) ואירועים שהמורה נועצת ישירות על הציר.
export default function YearTimeline({
  groupId,
  topics,
  onTopicDates,
}: {
  groupId: number;
  topics: YTopic[];
  onTopicDates: (id: number, dates: { startDate: string | null; endDate: string | null }) => void;
}) {
  const year = useMemo(() => currentSchoolYear(), []);
  const cal = useMemo(() => calendarFor(year), [year]);
  const bands = useMemo(() => monthBands(cal), [cal]);
  const total = dayDiff(cal.start, cal.end) + 1;
  const today = todayIso();

  // רוחב השם של כל חג: עד המרחק מהחג הסמוך אליו, כדי שהשמות לא יתנגשו (וייפרדו לשתי שורות כשצריך).
  const holidayLabels = useMemo(() => {
    const hs = cal.marks.filter((m) => m.kind === "holiday").sort((a, b) => (a.date < b.date ? -1 : 1));
    return hs.map((m, i) => {
      const gaps = [i > 0 ? dayDiff(hs[i - 1].date, m.date) : Infinity, i < hs.length - 1 ? dayDiff(m.date, hs[i + 1].date) : Infinity];
      const gap = Math.min(...gaps, 14);
      // חג צפוף ליד שכנו: השם נדחף קצת הצידה, הרחק מהשכן (התאריכים רצים משמאל לימין בציר, לכן שכן קודם נמצא מימין).
      const nearPrev = gaps[0] <= gaps[1];
      const shift = gap < 8 ? (nearPrev ? 20 : 80) : 50;
      return { date: m.date, name: m.name, width: `${(gap / total) * 100}%`, shift };
    });
  }, [cal, total]);

  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<YEvent[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [form, setForm] = useState<EventForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const trackRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpen(localStorage.getItem(`${OPEN_KEY}-${groupId}`) === "1");
    } catch {}
  }, [groupId]);
  useEffect(() => {
    call(`/api/groups/${groupId}/events`, "GET")
      .then((d: { events: YEvent[] }) => setEvents(d.events))
      .catch(() => {});
  }, [groupId]);

  const toggle = () => {
    setForm(null);
    setOpen((o) => {
      try {
        localStorage.setItem(`${OPEN_KEY}-${groupId}`, o ? "0" : "1");
      } catch {}
      return !o;
    });
  };

  // מיקום בציר: RTL, ולכן התחלת השנה בימין.
  const right = (iso: string) => `${(Math.min(Math.max(dayDiff(cal.start, iso), 0), total - 1) / total) * 100}%`;
  const span = (from: string, to: string) => `${((Math.max(dayDiff(from, to), 0) + 1) / total) * 100}%`;
  const inRange = (iso: string) => iso >= cal.start && iso <= cal.end;

  const dayFromX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect) return cal.start;
      const frac = (rect.right - clientX) / rect.width;
      return addDays(cal.start, Math.min(total - 1, Math.max(0, Math.floor(frac * total))));
    },
    [cal.start, total],
  );

  // המיקום האופקי (בפיקסלים, יחסית לכרטיס) של תאריך על הציר, כדי שהחלונית תיפתח מתחת לנקודה שנבחרה.
  const xOfDate = useCallback(
    (iso: string) => {
      const t = trackRef.current?.getBoundingClientRect();
      const s = sectionRef.current?.getBoundingClientRect();
      if (!t || !s) return 0;
      return t.right - ((dayDiff(cal.start, iso) + 0.5) / total) * t.width - s.left;
    },
    [cal.start, total],
  );

  function openForm(date: string) {
    setFormError("");
    const x = xOfDate(date);
    const width = sectionRef.current?.clientWidth ?? 600;
    const left = Math.max(8, Math.min(x - 152, width - 304 - 8));
    setForm({ date, kind: "exam", title: "", left, arrow: Math.max(14, Math.min(x - left - 6, 270)) });
  }

  function begin(e: ReactPointerEvent, d: Drag) {
    e.currentTarget.setPointerCapture(e.pointerId);
    e.stopPropagation();
    dragRef.current = d;
    setDrag(d);
  }
  function move(e: ReactPointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const day = dayFromX(e.clientX);
    let next = d;
    if (d.mode === "start") next = { ...d, start: day <= d.end ? day : d.end };
    else if (d.mode === "end") next = { ...d, end: day >= d.start ? day : d.start };
    else {
      const len = dayDiff(d.start, d.end);
      let s = addDays(day, -d.offset);
      if (s < cal.start) s = cal.start;
      if (addDays(s, len) > cal.end) s = addDays(cal.end, -len);
      next = { ...d, start: s, end: addDays(s, len) };
    }
    dragRef.current = next;
    setDrag(next);
  }
  function finish() {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (d) onTopicDates(d.id, { startDate: d.start, endDate: d.end });
  }

  async function saveEvent() {
    if (!form || !form.title.trim() || saving) return;
    setSaving(true);
    setFormError("");
    try {
      const d = (await call(`/api/groups/${groupId}/events`, "POST", { date: form.date, kind: form.kind, title: form.title.trim() })) as { event: YEvent };
      setEvents((prev) => [...prev, d.event].sort((a, b) => a.date.localeCompare(b.date)));
      setForm(null);
    } catch {
      setFormError("השמירה נכשלה. נסו שוב");
    } finally {
      setSaving(false);
    }
  }
  function removeEvent(id: number) {
    setEvents((prev) => prev.filter((x) => x.id !== id));
    call(`/api/events/${id}`, "DELETE").catch(() => {});
  }

  const rangeOf = (t: YTopic) => (drag?.id === t.id ? { s: drag.start, e: drag.end } : t.startDate && t.endDate ? { s: t.startDate, e: t.endDate } : null);

  // רקע משותף: חודשים לסירוגין. הכתם עצמו מספיק, בלי מסגרת.
  const backdrop = (
    <>
      {bands.map((b, i) => (
        <span
          key={b.key}
          className={`absolute inset-y-0 ${i % 2 === 0 ? "bg-black/[0.05]" : "bg-white/70"}`}
          style={{ right: right(b.from), width: span(b.from, b.to) }}
          aria-hidden
        />
      ))}
    </>
  );
  const todayMark = inRange(today) && (
    <span className="pointer-events-none absolute inset-y-0 z-10 w-px bg-ink/35" style={{ right: right(today) }} aria-hidden>
      <svg className="absolute -top-px start-1/2 -translate-x-1/2 text-ink/70 rtl:translate-x-1/2" width="9" height="7" viewBox="0 0 9 7" aria-hidden>
        <path d="M0.5 0.5h8L4.5 6.5z" fill="currentColor" />
      </svg>
    </span>
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-expanded={false}
        aria-label="ציר השנה: לחצו כדי לפתוח"
        title="ציר השנה: חגים, חופשות, נושאים ואירועים. לחצו לפתיחה"
        className="group relative mb-3 block h-8 w-full overflow-hidden rounded-full bg-white/40 text-start transition hover:bg-white/80"
      >
        {backdrop}
        <span className="absolute inset-x-5 top-1/2 h-px bg-ink/15" aria-hidden />
        {cal.breaks.map((b) => (
          <span key={b.from} className="absolute top-1/2 h-[6px] -translate-y-1/2 rounded-full bg-ink/12" style={{ right: right(b.from), width: span(b.from, b.to) }} title={b.name} aria-hidden />
        ))}
        {topics.map((t) => {
          const r = rangeOf(t);
          if (!r) return null;
          return <span key={t.id} className="absolute bottom-[5px] h-[2px] rounded-full opacity-60" style={{ right: right(r.s), width: span(r.s, r.e), background: t.color }} title={t.name} aria-hidden />;
        })}
        {cal.marks.map((m) => (
          <span
            key={m.date + m.name}
            className={`absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 translate-x-1/2 rounded-full ${m.kind === "memorial" ? "border border-ink/30 bg-white" : "bg-ink/35"}`}
            style={{ right: right(m.date) }}
            aria-hidden
          />
        ))}
        {events.map((ev) => (
          <span key={ev.id} className="absolute top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-[4px] ring-2 ring-white" style={{ right: right(ev.date), background: kindColor(ev.kind) }} aria-hidden />
        ))}
        {todayMark}
        <ChevronDown size={13} strokeWidth={2} className="absolute start-2 top-1/2 -translate-y-1/2 text-muted opacity-0 transition group-hover:opacity-100" aria-hidden />
      </button>
    );
  }

  return (
    <section ref={sectionRef} className="relative mb-3 rounded-3xl bg-white/60 p-3 pb-2" aria-label="ציר השנה">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <CalendarDays size={16} strokeWidth={2} className="text-muted" aria-hidden />
        <h3 className="text-sm font-bold">שנת הלימודים {hebrewYearLabel(addDays(cal.start, 60))}</h3>
        {!hasOfficialCalendar(year) && <span className="text-xs text-muted">לוח החופשות של השנה הזו עדיין לא הוזן</span>}
        <span className="text-xs text-muted">לחצו על הציר כדי לנעוץ אירוע. גוררים את קצות הנושא כדי לקבוע תקופה</span>
        <button className="btn-icon ms-auto !p-1" onClick={toggle} aria-label="סגירת ציר השנה" title="סגירה" aria-expanded>
          <ChevronUp size={16} strokeWidth={2} />
        </button>
      </div>

      <div ref={trackRef} className="relative overflow-hidden rounded-2xl">
        {/* שכבת הרקע: חודשים לסירוגין לאורך כל הגובה */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {backdrop}
        </div>

        {/* כותרות החודשים: לועזי ועברי */}
        <div className="relative h-11">
          {bands.map((b) => (
            <div key={b.key} className="absolute inset-y-0 overflow-hidden px-1.5 pt-1 text-center leading-tight" style={{ right: right(b.from), width: span(b.from, b.to) }}>
              <p className="truncate text-xs font-bold text-ink/80">{b.label}</p>
              <p className="truncate text-[0.62rem] text-muted">{b.hebrew}</p>
            </div>
          ))}
        </div>

        {/* הציר עצמו: חגים וחופשות, ואירועים. לחיצה בכל מקום עליו נועצת אירוע בתאריך הזה */}
        <div
          className="relative h-[3.5rem] cursor-copy"
          onClick={(e) => openForm(dayFromX(e.clientX))}
          title="לחצו על הציר כדי לנעוץ אירוע בתאריך הזה"
        >
          <span className="pointer-events-none absolute inset-x-3 top-3 h-px bg-ink/20" aria-hidden />
          {cal.breaks.map((b) => (
            <span key={b.from} className="pointer-events-none absolute top-[0.55rem] h-2 rounded-full bg-ink/15" style={{ right: right(b.from), width: span(b.from, b.to) }}>
              <span className="sr-only">{b.name}</span>
            </span>
          ))}
          {cal.marks.map((m) => (
            <span key={m.date + m.name} className="pointer-events-none absolute top-0 translate-x-1/2" style={{ right: right(m.date) }}>
              <span className={`mx-auto mt-[0.45rem] block h-3 w-3 rounded-full ${m.kind === "memorial" ? "border border-ink/40 bg-white" : "bg-ink/45"}`} />
            </span>
          ))}
          {/* שמות החגים: צמודים לקו, בגובה אחד. כשצפוף, השם יורד לשתי שורות לפי המרחק מהחג הסמוך. ימי זיכרון מציגים שם בריחוף. */}
          {holidayLabels.map((h) => (
            <span
              key={`lbl-${h.date}${h.name}`}
              className="pointer-events-none absolute top-[1.4rem] min-w-[1.3rem] text-center text-[0.56rem] leading-[0.7rem] text-ink/70"
              style={{ right: right(h.date), width: h.width, transform: `translateX(${h.shift}%)` }}
            >
              {h.name}
            </span>
          ))}
          {/* שמות וגבולות לריחוף: שכבה שמקבלת עכבר מעל הנקודות */}
          {cal.marks.map((m) => (
            <span
              key={`tip-${m.date}${m.name}`}
              className="absolute top-[0.3rem] h-4 w-4 translate-x-1/2 rounded-full"
              style={{ right: right(m.date) }}
              title={`${m.name}: ${dateLabel(m.date)}`}
            />
          ))}
          {cal.breaks.map((b) => (
            <span key={`btip-${b.from}`} className="absolute top-[0.45rem] h-3 rounded-full" style={{ right: right(b.from), width: span(b.from, b.to) }} title={`${b.name}: ${dateLabel(b.from)} עד ${dateLabel(b.to)}`} />
          ))}
          {/* אירועים שננעצו */}
          {events.map((ev) => (
            <span
              key={ev.id}
              className="group/ev absolute top-[0.25rem] z-20 translate-x-1/2"
              style={{ right: right(ev.date) }}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="block h-[1.15rem] w-[1.15rem] cursor-default rounded-[6px] ring-2 ring-white" style={{ background: kindColor(ev.kind) }} />
              <span className="absolute top-full start-1/2 z-30 mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded-xl bg-ink px-2.5 py-1 text-[0.68rem] leading-snug text-white group-hover/ev:block rtl:translate-x-1/2">
                <b>{ev.title}</b>
                <br />
                {dateLabel(ev.date)}
              </span>
            </span>
          ))}
        </div>

        {/* נושאים: בגובה אחד, כי הם רצים בזה אחר זה. נושא בלי תאריכים מקבל שורה משלו עד שמסמנים אותו */}
        <div className="relative py-1" onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} style={{ touchAction: "none" }}>
          {topics.some((t) => rangeOf(t)) && (
            <div className="relative h-7">
              {topics.map((t) => {
                const r = rangeOf(t);
                if (!r) return null;
                return (
                  <div key={t.id} className="group/bar absolute inset-y-1 rounded-full hover:z-20" style={{ right: right(r.s), width: span(r.s, r.e), background: `color-mix(in srgb, ${t.color} 45%, white)` }}>
                    <span
                      className="absolute inset-0 flex cursor-grab items-center overflow-hidden px-3 text-[0.68rem] font-bold text-ink/80 active:cursor-grabbing"
                      onPointerDown={(e) => begin(e, { id: t.id, mode: "move", start: r.s, end: r.e, offset: dayDiff(r.s, dayFromX(e.clientX)) })}
                      onPointerMove={move}
                      onPointerUp={finish}
                      title={`${t.name}: ${dateLabel(r.s)} עד ${dateLabel(r.e)}`}
                    >
                      <span className="truncate">{t.name}</span>
                    </span>
                    {(["start", "end"] as const).map((edge) => (
                      <span
                        key={edge}
                        className="absolute top-1/2 z-10 h-5 w-2.5 -translate-y-1/2 cursor-ew-resize rounded-full bg-white shadow ring-1 ring-black/15"
                        style={edge === "start" ? { right: -5 } : { left: -5 }}
                        onPointerDown={(e) => begin(e, { id: t.id, mode: edge, start: r.s, end: r.e, offset: 0 })}
                        onPointerMove={move}
                        onPointerUp={finish}
                        aria-label={edge === "start" ? `תחילת ${t.name}` : `סוף ${t.name}`}
                      />
                    ))}
                    <button
                      type="button"
                      className="absolute -top-1 end-1 hidden h-4 w-4 items-center justify-center rounded-full bg-white text-muted shadow ring-1 ring-black/10 group-hover/bar:flex"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onTopicDates(t.id, { startDate: null, endDate: null })}
                      aria-label={`הסרת ${t.name} מהציר`}
                      title="הסרה מהציר"
                    >
                      <X size={10} strokeWidth={2.5} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {topics.map((t) => {
            if (rangeOf(t)) return null;
            return (
              <div
                key={t.id}
                className="relative h-7"
                onPointerDown={(e) => {
                  // נושא בלי תאריכים: לחיצה וגרירה על השורה יוצרת תקופה.
                  const day = dayFromX(e.clientX);
                  begin(e, { id: t.id, mode: "end", start: day, end: addDays(day, 13) > cal.end ? cal.end : addDays(day, 13), offset: 0 });
                }}
                style={{ cursor: "crosshair" }}
              >
                <span className="pointer-events-none absolute inset-y-0 start-2 flex items-center gap-1.5 text-[0.68rem] text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                  {t.name}: גוררים על השורה כדי לסמן תקופה
                </span>
              </div>
            );
          })}
        </div>
        {todayMark}
      </div>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[0.68rem] text-muted">
        <span>היום: {dateLabel(today)}</span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-ink/45" /> חג
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full border border-ink/40 bg-white" /> יום זיכרון
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-4 rounded-full bg-ink/15" /> חופשה
        </span>
        {KINDS.map((k) => (
          <span key={k.key} className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-[3px]" style={{ background: k.color }} /> {k.label}
          </span>
        ))}
      </p>

      {events.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5 px-1">
          {events.map((ev) => (
            <li key={ev.id} className="flex items-center gap-1.5 rounded-full border border-line bg-white py-0.5 pe-1 ps-2.5 text-xs">
              <span className="h-2 w-2 rounded-[3px]" style={{ background: kindColor(ev.kind) }} />
              <span className="font-medium">{ev.title}</span>
              <span className="text-muted">{dateLabel(ev.date)}</span>
              <button className="btn-icon !p-0.5" onClick={() => removeEvent(ev.id)} aria-label={`מחיקת האירוע ${ev.title}`} title="מחיקה">
                <X size={12} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* חלונית האירוע: נפתחת מתחת לנקודה שנבחרה על הציר */}
      {form && (
        <div
          className="absolute z-40 w-[19rem] max-w-[calc(100%-1rem)] rounded-2xl border border-line bg-white p-3 shadow-xl"
          style={{ top: "5.2rem", left: form.left }}
          role="dialog"
          aria-label="אירוע חדש"
        >
          <span
            className="absolute -top-1.5 h-3 w-3 rotate-45 border-s border-t border-line bg-white"
            style={{ left: form.arrow }}
            aria-hidden
          />
          <div className="mb-2 flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold leading-tight">{hebrewDate(form.date)}</p>
              <p className="text-xs text-muted">{dateLabel(form.date).split(" · ")[1]}</p>
            </div>
            <input
              type="date"
              className="field !w-[8.5rem] !py-1 text-xs"
              value={form.date}
              min={cal.start}
              max={cal.end}
              onChange={(e) => e.target.value && setForm({ ...form, date: e.target.value })}
              aria-label="תאריך האירוע"
            />
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => setForm({ ...form, kind: k.key })}
                aria-pressed={form.kind === k.key}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${form.kind === k.key ? "border-ink/40 bg-page font-bold" : "border-line text-muted"}`}
              >
                <span className="h-2 w-2 rounded-[3px]" style={{ background: k.color }} />
                {k.label}
              </button>
            ))}
          </div>
          <input
            className="field mb-2 !py-1.5 text-sm"
            placeholder="כותרת (למשל: מבחן בקשרים כימיים)"
            value={form.title}
            maxLength={80}
            autoFocus
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveEvent();
              if (e.key === "Escape") setForm(null);
            }}
          />
          {formError && <p className="mb-1.5 text-xs text-coral">{formError}</p>}
          <div className="flex gap-2">
            <button className="btn btn-primary !py-1 text-sm" disabled={saving || !form.title.trim()} onClick={saveEvent}>
              {saving ? "שומרים…" : "שמירה"}
            </button>
            <button className="btn btn-ghost !py-1 text-sm" onClick={() => setForm(null)}>
              ביטול
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

"use client";

import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import {
  addDays,
  calendarFor,
  currentSchoolYear,
  dateLabel,
  dayDiff,
  hasOfficialCalendar,
  monthBands,
  todayIso,
} from "@/lib/school-calendar";

type YTopic = { id: number; name: string; color: string; startDate: string | null; endDate: string | null };
type YEvent = { id: number; date: string; kind: "exam" | "cancel" | "other"; title: string };
type Drag = { id: number; mode: "start" | "end" | "move"; start: string; end: string; offset: number };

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
const heYearNumber = new Intl.DateTimeFormat("en-u-ca-hebrew", { year: "numeric", timeZone: "UTC" });

// שנה עברית באותיות (5787 הופך לתשפ"ז). הדפדפנים לא תמיד מחזירים אותיות, ולכן מחשבים בעצמנו.
function gematriaYear(n: number): string {
  let rest = n % 1000;
  const letters: Array<[number, string]> = [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"], [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"], [10, "י"], [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"], [3, "ג"], [2, "ב"], [1, "א"]];
  let out = "";
  for (const [v, l] of letters) {
    while (rest >= v) {
      out += l;
      rest -= v;
    }
  }
  return out.length > 1 ? `${out.slice(0, -1)}"${out.slice(-1)}` : out;
}
const heYear = { format: (d: Date) => gematriaYear(parseInt(heYearNumber.format(d), 10)) };

// ציר שנתי: קו דק ושקט שנפתח לתצוגה מלאה בלחיצה. חודשים לסירוגין באפור ולבן, חגים וחופשות,
// "אנחנו כאן", תקופות הנושאים (גוררים את הקצוות) ואירועים שהמורה נועצת.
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

  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<YEvent[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [form, setForm] = useState<{ date: string; kind: YEvent["kind"]; title: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpen(localStorage.getItem(OPEN_KEY) === "1");
    } catch {}
  }, []);
  useEffect(() => {
    call(`/api/groups/${groupId}/events`, "GET")
      .then((d: { events: YEvent[] }) => setEvents(d.events))
      .catch(() => {});
  }, [groupId]);

  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(OPEN_KEY, o ? "0" : "1");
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
    if (!form || !form.title.trim()) return;
    setSaving(true);
    try {
      const d = (await call(`/api/groups/${groupId}/events`, "POST", form)) as { event: YEvent };
      setEvents((prev) => [...prev, d.event].sort((a, b) => a.date.localeCompare(b.date)));
      setForm(null);
    } catch {
    } finally {
      setSaving(false);
    }
  }
  async function removeEvent(id: number) {
    setEvents((prev) => prev.filter((x) => x.id !== id));
    call(`/api/events/${id}`, "DELETE").catch(() => {});
  }

  const rangeOf = (t: YTopic) => (drag?.id === t.id ? { s: drag.start, e: drag.end } : t.startDate && t.endDate ? { s: t.startDate, e: t.endDate } : null);

  // רקע משותף: חודשים לסירוגין, "אנחנו כאן" וקו האמצע.
  const backdrop = (
    <>
      {bands.map((b, i) => (
        <span
          key={b.key}
          className={`absolute inset-y-0 ${i % 2 === 0 ? "bg-black/[0.045]" : "bg-white/60"}`}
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
        className="group relative mb-3 block h-7 w-full overflow-hidden rounded-full border border-line bg-white/50 text-start transition hover:border-blue/40 hover:bg-white"
      >
        {backdrop}
        <span className="absolute inset-x-0 top-1/2 h-px bg-ink/15" aria-hidden />
        {cal.breaks.map((b) => (
          <span key={b.from} className="absolute top-1/2 h-[5px] -translate-y-1/2 rounded-full bg-ink/12" style={{ right: right(b.from), width: span(b.from, b.to) }} title={b.name} aria-hidden />
        ))}
        {topics.map((t, i) => {
          const r = rangeOf(t);
          if (!r) return null;
          return (
            <span key={t.id} className="absolute h-[3px] rounded-full opacity-60" style={{ right: right(r.s), width: span(r.s, r.e), top: 4 + (i % 3) * 3, background: t.color }} aria-hidden />
          );
        })}
        {cal.marks.map((m) => (
          <span
            key={m.date + m.name}
            className={`absolute top-1/2 h-1.5 w-1.5 -translate-y-1/2 translate-x-1/2 rounded-full ${m.kind === "memorial" ? "border border-ink/30 bg-white" : "bg-ink/35"}`}
            style={{ right: right(m.date) }}
            aria-hidden
          />
        ))}
        {events.map((ev) => (
          <span key={ev.id} className="absolute bottom-1 h-2 w-2 translate-x-1/2 rounded-sm" style={{ right: right(ev.date), background: kindColor(ev.kind) }} aria-hidden />
        ))}
        {todayMark}
        <ChevronDown size={13} strokeWidth={2} className="absolute start-2 top-1/2 -translate-y-1/2 text-muted opacity-0 transition group-hover:opacity-100" aria-hidden />
      </button>
    );
  }

  return (
    <section className="relative mb-3 rounded-3xl border border-line bg-white/70 p-3 pb-2 shadow-sm" aria-label="ציר השנה">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <CalendarDays size={16} strokeWidth={2} className="text-muted" aria-hidden />
        <h3 className="text-sm font-bold">שנת הלימודים {heYear.format(new Date(Date.UTC(year, 9, 1)))}</h3>
        {!hasOfficialCalendar(year) && <span className="text-xs text-muted">לוח החופשות של השנה הזו עדיין לא הוזן</span>}
        <span className="text-xs text-muted">גוררים את קצות הנושא כדי לקבוע מתי הוא מתחיל ונגמר</span>
        <button
          className="btn btn-ghost ms-auto !gap-1 !px-3 !py-1 text-xs"
          onClick={() => setForm({ date: inRange(today) ? today : cal.start, kind: "exam", title: "" })}
        >
          <Plus size={14} strokeWidth={2} /> אירוע
        </button>
        <button className="btn-icon !p-1" onClick={toggle} aria-label="סגירת ציר השנה" title="סגירה" aria-expanded>
          <ChevronUp size={16} strokeWidth={2} />
        </button>
      </div>

      <div ref={trackRef} className="relative overflow-hidden rounded-2xl border border-line/70">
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

        {/* חגים וחופשות על קו אחד דק */}
        <div className="relative h-[4.9rem]">
          <span className="absolute inset-x-0 top-3 h-px bg-ink/15" aria-hidden />
          {cal.breaks.map((b) => (
            <span key={b.from} className="absolute top-[0.6rem] h-[7px] rounded-full bg-ink/15" style={{ right: right(b.from), width: span(b.from, b.to) }} title={`${b.name}: ${dateLabel(b.from)} עד ${dateLabel(b.to)}`}>
              <span className="sr-only">{b.name}</span>
            </span>
          ))}
          {cal.marks.map((m) => {
            // רק לחגים יש שם גלוי (בארבע גבהים לסירוגין כדי שלא יתנגשו); ימי זיכרון מציגים שם בריחוף.
            const labelIndex = cal.marks.filter((x) => x.kind === "holiday").findIndex((x) => x === m);
            return (
              <span key={m.date + m.name} className="absolute top-0 translate-x-1/2" style={{ right: right(m.date) }}>
                <span
                  className={`mx-auto mt-[0.55rem] block h-2 w-2 rounded-full ${m.kind === "memorial" ? "border border-ink/40 bg-white" : "bg-ink/45"}`}
                  title={`${m.name}: ${dateLabel(m.date)}`}
                />
                {labelIndex >= 0 && (
                  <span
                    className="absolute start-1/2 -translate-x-1/2 whitespace-nowrap text-[0.6rem] leading-none text-ink/70 rtl:translate-x-1/2"
                    style={{ top: 26 + (labelIndex % 4) * 11 }}
                  >
                    {m.name}
                  </span>
                )}
              </span>
            );
          })}
        </div>

        {/* נושאים: שורה לכל נושא; גוררים קצה, או את כל הפס */}
        <div className="relative border-t border-line/60 py-1">
          {topics.map((t) => {
            const r = rangeOf(t);
            return (
              <div
                key={t.id}
                className="relative h-7"
                onPointerDown={(e) => {
                  if (r) return;
                  // נושא בלי תאריכים: לחיצה וגרירה על השורה יוצרת תקופה.
                  const day = dayFromX(e.clientX);
                  begin(e, { id: t.id, mode: "end", start: day, end: addDays(day, 13) > cal.end ? cal.end : addDays(day, 13), offset: 0 });
                }}
                onPointerMove={move}
                onPointerUp={finish}
                onPointerCancel={finish}
                style={{ touchAction: "none", cursor: r ? undefined : "crosshair" }}
              >
                {r ? (
                  <div className="group/bar absolute inset-y-1 rounded-full" style={{ right: right(r.s), width: span(r.s, r.e), background: `color-mix(in srgb, ${t.color} 30%, white)`, boxShadow: `inset 0 0 0 1.5px ${t.color}` }}>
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
                ) : (
                  <span className="pointer-events-none absolute inset-y-0 start-2 flex items-center gap-1.5 text-[0.68rem] text-muted">
                    <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                    {t.name}: גוררים על השורה כדי לסמן תקופה
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* אירועים */}
        <div className="relative h-9 border-t border-line/60" onClick={(e) => setForm({ date: dayFromX(e.clientX), kind: "exam", title: "" })} style={{ cursor: "copy" }} title="לחצו על התאריך כדי להוסיף אירוע">
          {events.length === 0 && <span className="pointer-events-none absolute start-2 top-1/2 -translate-y-1/2 text-[0.68rem] text-muted">לחצו כאן כדי לנעוץ אירוע: מבחן, שיעור שמתבטל ועוד</span>}
          {events.map((ev) => (
            <span
              key={ev.id}
              className="group/ev absolute top-1/2 -translate-y-1/2 translate-x-1/2"
              style={{ right: right(ev.date) }}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="block h-3 w-3 rounded-sm ring-2 ring-white" style={{ background: kindColor(ev.kind) }} title={`${ev.title}: ${dateLabel(ev.date)}`} />
              <span className="absolute -top-0.5 start-1/2 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-ink px-2 py-0.5 text-[0.65rem] text-white group-hover/ev:block rtl:translate-x-1/2">
                {ev.title}
              </span>
            </span>
          ))}
        </div>
        {todayMark}
      </div>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[0.68rem] text-muted">
        <span>היום: {dateLabel(today)}</span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-ink/45" /> חג
        </span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full border border-ink/40 bg-white" /> יום זיכרון
        </span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-4 rounded-full bg-ink/15" /> חופשה
        </span>
      </p>

      {events.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1.5 px-1">
          {events.map((ev) => (
            <li key={ev.id} className="flex items-center gap-1.5 rounded-full border border-line bg-white py-0.5 pe-1 ps-2.5 text-xs">
              <span className="h-2 w-2 rounded-sm" style={{ background: kindColor(ev.kind) }} />
              <span className="font-medium">{ev.title}</span>
              <span className="text-muted">{dateLabel(ev.date)}</span>
              <button className="btn-icon !p-0.5" onClick={() => removeEvent(ev.id)} aria-label={`מחיקת האירוע ${ev.title}`} title="מחיקה">
                <X size={12} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {form && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2.5" role="group" aria-label="אירוע חדש">
          <input
            type="date"
            className="field !w-auto !py-1 text-sm"
            value={form.date}
            min={cal.start}
            max={cal.end}
            onChange={(e) => e.target.value && setForm({ ...form, date: e.target.value })}
            aria-label="תאריך האירוע"
          />
          <span className="text-xs text-muted">{dateLabel(form.date)}</span>
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              onClick={() => setForm({ ...form, kind: k.key })}
              aria-pressed={form.kind === k.key}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${form.kind === k.key ? "border-ink/40 bg-page font-bold" : "border-line text-muted"}`}
            >
              <span className="h-2 w-2 rounded-sm" style={{ background: k.color }} />
              {k.label}
            </button>
          ))}
          <input
            className="field !w-48 !py-1 text-sm"
            placeholder="כותרת (למשל: מבחן בקשרים כימיים)"
            value={form.title}
            maxLength={80}
            autoFocus
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && saveEvent()}
          />
          <button className="btn btn-primary !py-1 text-sm" disabled={saving || !form.title.trim()} onClick={saveEvent}>
            שמירה
          </button>
          <button className="btn btn-ghost !py-1 text-sm" onClick={() => setForm(null)}>
            ביטול
          </button>
        </div>
      )}
    </section>
  );
}

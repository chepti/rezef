"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, ChartColumn, Lightbulb, Pencil, Undo2, X, Check, CircleCheck, Clock, Cloud, Download, Info, Layers, LayoutGrid, LifeBuoy, Pin, RefreshCw, Repeat, TriangleAlert, Users } from "lucide-react";
import type { ConceptStat, Overview as Data } from "@/lib/insights";
import { ActivityDialog } from "./board-html";
import SubmissionsDialog from "./board-submissions";

type Payload = Data & { group: { id: number; name: string } };
type Item = Data["items"][number];

const TABS = [
  { key: "matrix", label: "סקירה", icon: LayoutGrid },
  { key: "topics", label: "לפי נושא", icon: Layers },
  { key: "concepts", label: "מושגים", icon: Cloud },
  { key: "students", label: "תלמידים", icon: Users },
  { key: "polls", label: "סקרים והשערות", icon: ChartColumn },
] as const;
type Tab = (typeof TABS)[number]["key"];

const clock = (s: number | null) => (s == null ? "" : s < 60 ? `${s} שנ׳` : `${Math.round(s / 60)} דק׳`);
// ירוק מ-80, כתום מ-50, אדום מתחת.
const tone = (p: number) => (p >= 80 ? "#15803d" : p >= 50 ? "var(--orange)" : "var(--coral)");
// צבע ענן המושגים: אדום (שליטה נמוכה) דרך כתום וצהוב לירוק (שליטה גבוהה).
// מתחת ל-50 אדום עד כתום, מעל זה צהוב עד ירוק.
const masteryColor = (m: number) => `hsl(${Math.round(m < 50 ? m * 0.8 : 40 + (m - 50) * 1.8)} 70% 38%)`;
const tries = (n: number) => (n === 1 ? "ניסיון אחד" : `${n} ניסיונות`);
const qs = (n: number) => (n === 1 ? "שאלה אחת" : `${n} שאלות`);

const INSIGHT_STYLE = {
  warn: { box: "border-coral/40 bg-coral/5", icon: TriangleAlert, color: "text-coral" },
  info: { box: "border-blue/30 bg-blue-soft", icon: Info, color: "text-blue-dark" },
  good: { box: "border-green-600/30 bg-green-600/5", icon: CircleCheck, color: "text-green-700" },
} as const;

function Cell({ cell, label }: { cell: Data["cells"][number][number]; label: string }) {
  const base = "relative flex h-8 w-9 items-center justify-center rounded-lg text-[0.7rem] font-bold tabular-nums";
  const detail = `${label}${cell.attempts ? ` · ${tries(cell.attempts)}` : ""}${cell.percent != null ? ` · הצלחה ${cell.percent}% (הניסיון הטוב ביותר)` : ""}${cell.firstTry != null && cell.attempts > 1 ? ` · בניסיון ראשון ${cell.firstTry}%` : ""}${cell.hints ? ` · רמזים: ${cell.hints}` : ""}${cell.seconds ? ` · ${clock(cell.seconds)}` : ""}${cell.help ? " · ביקש/ה עזרה" : ""}`;
  return (
    <span className={`${base} ${cell.status === "done" ? "bg-green-600 text-white" : cell.status === "working" ? "bg-amber-100 text-amber-800 ring-1 ring-amber-300" : "bg-page text-transparent ring-1 ring-line"}`} title={detail}>
      {cell.status === "done" ? (cell.percent != null ? cell.percent : <Check size={14} strokeWidth={2} />) : cell.status === "working" ? (cell.percent != null ? cell.percent : "…") : "·"}
      {cell.help && (
        <span className="absolute -top-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full bg-coral text-white">
          <LifeBuoy size={10} strokeWidth={2} />
        </span>
      )}
    </span>
  );
}

function download(name: string, rows: string[][]) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Overview({ groupId }: { groupId: number }) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("matrix");
  const [topicFilter, setTopicFilter] = useState<number | "all">("all");
  const [picked, setPicked] = useState<number | null>(null);
  const [concept, setConcept] = useState<string | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  // שינוי שם אחרון, לביטול (כפתור או Ctrl+Z).
  const [undo, setUndo] = useState<{ id: number; prev: string; next: string } | null>(null);
  const [renameError, setRenameError] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/groups/${groupId}/overview`);
      if (r.status === 401) {
        window.location.href = "/";
        return;
      }
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "לא הצלחנו לטעון");
      setData(d as Payload);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "לא הצלחנו לטעון");
    } finally {
      setBusy(false);
    }
  }, [groupId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const patchName = useCallback(
    async (id: number, nickname: string) => {
      const res = await fetch(`/api/members/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ nickname }) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setRenameError(d.error ?? "לא הצלחנו לשמור את השם");
        return false;
      }
      setRenameError("");
      await load();
      return true;
    },
    [load],
  );

  async function rename(id: number, prev: string, next: string) {
    if (next.trim() === prev) return true;
    const ok = await patchName(id, next);
    if (ok) setUndo({ id, prev, next: next.trim() });
    return ok;
  }

  async function undoRename() {
    if (!undo) return;
    const u = undo;
    setUndo(null);
    await patchName(u.id, u.prev);
  }

  // Ctrl+Z מבטל את שינוי השם האחרון (לא בזמן הקלדה בשדה).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (!undo) return;
      e.preventDefault();
      undoRename();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const lessonOf = useMemo(() => new Map((data?.lessons ?? []).map((l) => [l.id, l])), [data]);
  const topicOf = useMemo(() => new Map((data?.topics ?? []).map((t) => [t.id, t])), [data]);

  if (error && !data) return <p className="p-10 text-coral">{error}</p>;
  if (!data) return <p className="p-10 text-muted">טוענים…</p>;

  const visibleItems = data.items.filter((i) => topicFilter === "all" || i.topicId === topicFilter);
  const topicsWithItems = data.topics.filter((t) => data.items.some((i) => i.topicId === t.id));

  function exportCsv() {
    if (!data) return;
    const rows: string[][] = [["כינוי", "נושא", "שיעור", "פריט", "סוג", "מצב", "הצלחה באחוזים (הניסיון הטוב ביותר)", "הצלחה בניסיון ראשון באחוזים", "שאלות עם רמז", "ניסיונות", "זמן עבודה בשניות", "ביקש/ה עזרה"]];
    for (const m of data.members)
      for (const it of data.items) {
        const c = data.cells[m.id][it.id];
        const l = lessonOf.get(it.lessonId);
        rows.push([
          m.nickname,
          topicOf.get(it.topicId)?.name ?? "",
          l ? `${l.number}. ${l.title}` : "",
          it.title,
          it.kind === "html" ? "פעילות" : "מטלה",
          c.status === "done" ? "הושלם" : c.status === "working" ? "בעבודה" : "לא התחיל",
          c.percent == null ? "" : String(c.percent),
          c.firstTry == null ? "" : String(c.firstTry),
          String(c.hints),
          String(c.attempts),
          String(c.seconds),
          c.help ? "כן" : "",
        ]);
      }
    download(`סיכום-${data.group.name}.csv`, rows);
  }

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/g/${groupId}`} className="btn btn-ghost">
          <ArrowRight size={16} strokeWidth={2} /> חזרה לרצף
        </Link>
        <div>
          <h1 className="text-3xl font-extrabold">סיכום ותובנות</h1>
          <p className="text-sm text-muted">{data.group.name}</p>
        </div>
        <div className="ms-auto flex gap-2">
          <button className="btn btn-ghost" onClick={load} disabled={busy} data-tip="רענון הנתונים">
            <RefreshCw size={16} strokeWidth={2} className={busy ? "animate-spin" : ""} /> רענון
          </button>
          <button className="btn btn-ghost" onClick={exportCsv} data-tip="קובץ CSV לפי תלמיד ופריט, לפתיחה ב-Excel או ב-Google Sheets" data-tip-edge="left">
            <Download size={16} strokeWidth={2} /> ייצוא
          </button>
        </div>
      </div>

      {/* תובנות: דברים שכדאי לשים לב אליהם */}
      <section className="grid gap-2.5 md:grid-cols-2" aria-label="תובנות">
        {data.insights.map((ins, i) => {
          const S = INSIGHT_STYLE[ins.tone];
          return (
            <p key={i} className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${S.box}`}>
              <S.icon size={20} strokeWidth={2} className={`mt-0.5 shrink-0 ${S.color}`} />
              <span className="leading-snug">{ins.text}</span>
            </p>
          );
        })}
      </section>

      <div className="flex flex-wrap gap-1.5" role="tablist">
        {TABS.filter((t) => t.key !== "polls" || data.polls.length > 0).map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${tab === t.key ? "border-ink bg-ink text-white" : "border-line bg-white text-muted hover:border-blue"}`}
          >
            <t.icon size={16} strokeWidth={2} /> {t.label}
          </button>
        ))}
      </div>

      {data.items.length === 0 && (
        <p className="rounded-3xl border border-dashed border-line bg-white/60 p-8 text-center text-muted">
          עוד אין מה לסכם. כשתפתחו לתלמידים שיעור עם מטלה או פעילות, הנתונים יופיעו כאן.
        </p>
      )}

      {tab === "matrix" && data.items.length > 0 && (
        <section className="flex flex-col gap-3">
          {topicsWithItems.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm text-muted">נושא:</span>
              {([{ id: "all" as const, name: "הכול" }, ...topicsWithItems.map((t) => ({ id: t.id as number, name: t.name }))] as Array<{ id: number | "all"; name: string }>).map((t) => (
                <button key={String(t.id)} onClick={() => setTopicFilter(t.id)} className={`rounded-full border px-3 py-1 text-sm transition ${topicFilter === t.id ? "border-blue bg-blue-soft text-blue-dark" : "border-line bg-white text-muted hover:border-blue"}`}>
                  {t.name}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-green-600" /> הושלם (מספר = הצלחה באחוזים, הניסיון הטוב ביותר)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-100 ring-1 ring-amber-300" /> בעבודה</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-page ring-1 ring-line" /> עוד לא התחיל</span>
            <span className="inline-flex items-center gap-1.5"><LifeBuoy size={12} strokeWidth={2} className="text-coral" /> ביקש/ה עזרה</span>
          </div>
          <div className="overflow-x-auto rounded-3xl border border-line bg-white shadow-sm">
            <table className="border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="sticky start-0 z-10 min-w-32 border-b border-line bg-white p-2 text-start text-muted">תלמיד/ה</th>
                  {visibleItems.map((it) => {
                    const t = topicOf.get(it.topicId);
                    return (
                      <th key={it.id} className="w-24 min-w-24 max-w-24 border-b border-line p-1.5 align-bottom font-normal">
                        <button className="flex w-full flex-col items-center gap-1 rounded-lg p-1 text-center transition hover:bg-blue-soft" onClick={() => setOpen(it)} title={`${it.title}. לחיצה לפירוט`}>
                          <span className="h-1 w-full rounded-full" style={{ background: t?.color ?? "#9aa3b2" }} />
                          {it.kind === "html" ? <Activity size={14} strokeWidth={2} className="text-blue-dark" /> : <Pin size={14} strokeWidth={2} className="text-orange" />}
                          <span className="line-clamp-2 w-full text-[0.7rem] font-medium leading-tight">{it.title}</span>
                        </button>
                      </th>
                    );
                  })}
                  <th className="border-b border-line p-2 text-muted">סה״כ</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => {
                  const st = data.students.find((s) => s.id === m.id);
                  return (
                    <tr key={m.id} className="hover:bg-page/60">
                      <td className="sticky start-0 z-10 border-b border-line bg-white p-2">
                        <button className="font-medium hover:text-blue-dark hover:underline" onClick={() => { setPicked(m.id); setTab("students"); }}>
                          {m.nickname}
                        </button>
                      </td>
                      {visibleItems.map((it) => (
                        <td key={it.id} className="border-b border-line p-1.5 text-center">
                          <div className="flex justify-center"><Cell cell={data.cells[m.id][it.id]} label={`${m.nickname} · ${it.title}`} /></div>
                        </td>
                      ))}
                      <td className="border-b border-line p-2 text-center tabular-nums text-muted">{st ? `${st.done}/${st.total}` : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td className="sticky start-0 bg-white p-2 text-xs font-bold text-muted">הושלמו</td>
                  {visibleItems.map((it) => (
                    <td key={it.id} className="p-1.5 text-center text-xs tabular-nums">
                      <span className="font-bold">{it.done}/{data.members.length}</span>
                      {it.avgPercent != null && <span className="block" style={{ color: tone(it.avgPercent) }}>{it.avgPercent}%</span>}
                      {it.avgAttempts != null && <span className="block text-muted">×{it.avgAttempts}</span>}
                    </td>
                  ))}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-muted">מתחת לכל פריט: כמה השלימו, אחוז ההצלחה הממוצע, ובכמה ניסיונות בממוצע (×). אחוז ההצלחה נספר לפי הניסיון הטוב ביותר של כל תלמיד/ה.</p>
        </section>
      )}

      {tab === "topics" && (
        <section className="grid gap-4 lg:grid-cols-2">
          {data.topicStats.map((ts) => {
            const t = topicOf.get(ts.id);
            const its = data.items.filter((i) => i.topicId === ts.id);
            return (
              <article key={String(ts.id)} className="overflow-hidden rounded-3xl border border-line bg-white shadow-sm">
                <div className="flex items-center gap-3 px-5 py-4" style={{ background: `color-mix(in srgb, ${t?.color ?? "#9aa3b2"} 14%, white)` }}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg text-white" style={{ background: t?.color ?? "#9aa3b2" }}><Layers size={18} strokeWidth={2} /></span>
                  <h2 className="flex-1 text-xl font-extrabold">{t?.name}</h2>
                  <span className="text-sm text-muted">{ts.items} פריטים</span>
                </div>
                <div className="flex flex-col gap-3 p-5">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div><p className="text-2xl font-extrabold tabular-nums">{ts.completion ?? "–"}{ts.completion != null && "%"}</p><p className="text-xs text-muted">השלמה</p></div>
                    <div><p className="text-2xl font-extrabold tabular-nums" style={{ color: ts.avgPercent != null ? tone(ts.avgPercent) : undefined }}>{ts.avgPercent ?? "–"}{ts.avgPercent != null && "%"}</p><p className="text-xs text-muted">הצלחה ממוצעת</p></div>
                    <div><p className="text-2xl font-extrabold tabular-nums">{clock(ts.avgSeconds) || "–"}</p><p className="text-xs text-muted">זמן עבודה לפריט</p></div>
                  </div>
                  {ts.weak.length > 0 && (
                    <p className="flex flex-wrap items-center gap-1.5 text-sm">
                      <TriangleAlert size={15} strokeWidth={2} className="text-coral" /> מושגים לחיזוק:
                      {ts.weak.map((w) => <span key={w} className="rounded-full bg-coral/10 px-2.5 py-0.5 text-coral">{w}</span>)}
                    </p>
                  )}
                  <ul className="flex flex-col divide-y divide-line">
                    {its.map((it) => (
                      <li key={it.id}>
                        <button className="flex w-full items-center gap-2 py-2 text-start text-sm hover:text-blue-dark" onClick={() => setOpen(it)}>
                          {it.kind === "html" ? <Activity size={15} strokeWidth={2} className="shrink-0 text-blue-dark" /> : <Pin size={15} strokeWidth={2} className="shrink-0 text-orange" />}
                          <span className="min-w-0 flex-1 truncate">{it.title}</span>
                          {it.avgAttempts != null && <span className="inline-flex items-center gap-0.5 text-xs text-muted" title="ניסיונות בממוצע"><Repeat size={12} strokeWidth={2} />{it.avgAttempts}</span>}
                          {it.avgPercent != null && <span className="text-xs font-bold tabular-nums" style={{ color: tone(it.avgPercent) }}>{it.avgPercent}%</span>}
                          <span className="w-12 text-end text-xs tabular-nums text-muted">{it.done}/{data.members.length}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {tab === "concepts" && <ConceptCloud concepts={data.concepts} selected={concept} onSelect={setConcept} />}

      {tab === "polls" && (
        <section className="grid gap-4 lg:grid-cols-2">
          {data.polls.map((p) => (
            <article key={p.itemId} className="flex flex-col gap-4 rounded-3xl border border-line bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-lg font-extrabold"><ChartColumn size={18} strokeWidth={2} className="text-blue-dark" />{p.title}</h2>
              {p.results.map((r) => (
                <div key={r.key}>
                  <h3 className="mb-2 text-sm font-bold">{r.q} <span className="font-normal text-muted">({r.total} ענו)</span></h3>
                  <ul className="flex flex-col gap-1.5">
                    {r.counts.map((c, i) => (
                      <li key={i} className="flex items-center gap-2 text-sm">
                        <span className="w-32 shrink-0 truncate" title={c.response}>{c.response}</span>
                        <span className="h-5 flex-1 overflow-hidden rounded-full bg-page"><span className="block h-full rounded-full bg-blue" style={{ width: `${Math.round((c.n / r.total) * 100)}%` }} /></span>
                        <span className="w-14 text-end tabular-nums text-muted">{c.n} ({Math.round((c.n / r.total) * 100)}%)</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </article>
          ))}
        </section>
      )}

      {tab === "students" && <StudentsTab data={data} picked={picked} onPick={setPicked} onItem={setOpen} onRename={rename} renameError={renameError} />}

      {undo && (
        <div className="fixed bottom-16 start-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-5 py-2.5 text-sm text-white shadow-lg" role="status" dir="rtl">
          <span>השם שונה ל“{undo.next}”</span>
          <button className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 font-medium hover:bg-white/25" onClick={undoRename}>
            <Undo2 size={14} strokeWidth={2} /> ביטול
          </button>
          <button className="rounded-full p-1 hover:bg-white/15" aria-label="סגירה" onClick={() => setUndo(null)}>
            <X size={14} strokeWidth={2} />
          </button>
        </div>
      )}

      {open && (open.kind === "html" ? <ActivityDialog lessonItemId={open.id} title={open.title} url={open.url} onClose={() => { setOpen(null); load(); }} /> : <SubmissionsDialog lessonItemId={open.id} title={open.title} onClose={() => { setOpen(null); load(); }} />)}
    </main>
  );
}

/* ---------- ענן מושגים ---------- */

function ConceptCloud({ concepts, selected, onSelect }: { concepts: ConceptStat[]; selected: string | null; onSelect: (c: string | null) => void }) {
  const words = useMemo(() => [...concepts].sort((a, b) => a.name.localeCompare(b.name, "he")), [concepts]);
  if (!words.length)
    return (
      <p className="rounded-3xl border border-dashed border-line bg-white/60 p-8 text-center text-muted">
        עוד אין מושגים. הם מגיעים מפעילויות שמדווחות מושג לכל שאלה (ההנחיה לבינה כבר דורשת את זה).
      </p>
    );
  const max = Math.max(...words.map((w) => w.students));
  const min = Math.min(...words.map((w) => w.students));
  const size = (n: number) => (max === min ? 28 : Math.round(16 + 32 * Math.pow((n - min) / (max - min), 0.75)));
  const sel = words.find((w) => w.name === selected) ?? null;
  return (
    <section className="flex flex-col gap-4">
      <div className="rounded-3xl border border-line bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-muted">
          <span>גודל המילה = כמה תלמידים תרגלו את המושג</span>
          <span className="inline-flex items-center gap-2">
            צבע = רמת שליטה
            <span className="h-2.5 w-28 rounded-full" style={{ background: `linear-gradient(to left, ${masteryColor(100)}, ${masteryColor(60)}, ${masteryColor(0)})` }} />
            <span>חלש ← חזק</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-2 py-8" dir="rtl">
          {words.map((w) => (
            <button
              key={w.name}
              onClick={() => onSelect(selected === w.name ? null : w.name)}
              className={`rounded-xl px-2 font-extrabold leading-tight transition hover:scale-110 ${selected === w.name ? "bg-page ring-2 ring-current" : ""}`}
              style={{ fontSize: size(w.students), color: masteryColor(w.mastery) }}
              title={`${w.students === 1 ? "תלמיד/ה אחד/ת" : `${w.students} תלמידים`} · שליטה ${w.mastery}% · ${qs(w.questions)}`}
            >
              {w.name}
            </button>
          ))}
        </div>
      </div>
      {sel && (
        <article className="rounded-3xl border border-line bg-white p-5 shadow-sm">
          <h3 className="mb-2 flex items-center gap-3 text-xl font-extrabold" style={{ color: masteryColor(sel.mastery) }}>
            {sel.name}
            <span className="rounded-full bg-page px-3 py-0.5 text-sm font-bold tabular-nums">שליטה {sel.mastery}%</span>
          </h3>
          <p className="text-sm text-muted">תרגלו: {sel.students}. מספר השאלות: {sel.questions}. השליטה נמדדת לפי הניסיון הטוב ביותר של כל תלמיד בכל שאלה.</p>
          {sel.struggling.length > 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
              <TriangleAlert size={15} strokeWidth={2} className="text-coral" /> מתקשים:
              {sel.struggling.map((n) => <span key={n} className="rounded-full bg-coral/10 px-2.5 py-0.5 text-coral">{n}</span>)}
            </p>
          )}
          <p className="mt-3 text-sm">
            <span className="font-medium">מופיע ב:</span> {sel.items.map((i) => i.title).join(" · ")}
          </p>
        </article>
      )}
    </section>
  );
}

/* ---------- כרטיס תלמיד ---------- */

function StudentsTab({ data, picked, onPick, onItem, onRename, renameError }: { data: Payload; picked: number | null; onPick: (id: number) => void; onItem: (i: Item) => void; onRename: (id: number, prev: string, next: string) => Promise<boolean>; renameError: string }) {
  const [editing, setEditing] = useState<{ id: number; value: string } | null>(null);
  const order = [...data.students].sort((a, b) => (b.help > 0 ? 1 : 0) - (a.help > 0 ? 1 : 0) || (a.avgPercent ?? 101) - (b.avgPercent ?? 101));
  const cur = data.students.find((s) => s.id === (picked ?? order[0]?.id));
  const lessonOf = new Map(data.lessons.map((l) => [l.id, l]));
  return (
    <section className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <ul className="flex max-h-[70vh] flex-col gap-1.5 overflow-y-auto rounded-3xl border border-line bg-white p-2 shadow-sm">
        {order.map((s) => (
          <li key={s.id}>
            <button onClick={() => onPick(s.id)} className={`flex w-full items-center gap-2 rounded-2xl px-3 py-2 text-start transition ${cur?.id === s.id ? "bg-blue-soft" : "hover:bg-page"}`}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-bold text-white">{s.nickname.charAt(0)}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{s.nickname}</span>
              {s.help > 0 && <LifeBuoy size={15} strokeWidth={2} className="text-coral" />}
              {s.avgPercent != null && <span className="text-xs font-bold tabular-nums" style={{ color: tone(s.avgPercent) }}>{s.avgPercent}%</span>}
              <span className="text-xs tabular-nums text-muted">{s.done}/{s.total}</span>
            </button>
          </li>
        ))}
      </ul>
      {cur && (
        <article className="flex flex-col gap-4 rounded-3xl border border-line bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue text-2xl font-extrabold text-white">{cur.nickname.charAt(0)}</span>
            {editing?.id === cur.id ? (
              <form
                className="flex items-center gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await onRename(cur.id, cur.nickname, editing.value)) setEditing(null);
                }}
              >
                <input
                  className="field !py-1.5 text-lg font-bold"
                  value={editing.value}
                  maxLength={24}
                  autoFocus
                  aria-label="שם התלמיד/ה"
                  onChange={(e) => setEditing({ id: cur.id, value: e.target.value })}
                  onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                />
                <button type="submit" className="btn btn-primary">שמירה</button>
                <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>ביטול</button>
              </form>
            ) : (
              <h2 className="flex items-center gap-2 text-2xl font-extrabold">
                {cur.nickname}
                <button className="btn-icon" aria-label="עריכת השם" data-tip="עריכת השם (למשל כשהוקלד באנגלית או עם אימוג׳ים)" onClick={() => setEditing({ id: cur.id, value: cur.nickname })}>
                  <Pencil size={16} strokeWidth={2} />
                </button>
              </h2>
            )}
            {renameError && <p className="basis-full text-sm text-coral">{renameError}</p>}
            <dl className="ms-auto flex gap-6 text-center">
              <div><dt className="text-xs text-muted">הושלמו</dt><dd className="text-xl font-extrabold tabular-nums">{cur.done}/{cur.total}</dd></div>
              <div><dt className="text-xs text-muted">הצלחה</dt><dd className="text-xl font-extrabold tabular-nums" style={{ color: cur.avgPercent != null ? tone(cur.avgPercent) : undefined }}>{cur.avgPercent != null ? `${cur.avgPercent}%` : "–"}</dd></div>
              <div><dt className="text-xs text-muted">בניסיון ראשון</dt><dd className="text-xl font-extrabold tabular-nums">{cur.firstTry != null ? `${cur.firstTry}%` : "–"}</dd></div>
              <div><dt className="text-xs text-muted">שאלות עם רמז</dt><dd className="inline-flex items-center gap-1 text-xl font-extrabold tabular-nums"><Lightbulb size={16} strokeWidth={2} />{cur.hints}</dd></div>
              <div><dt className="text-xs text-muted">זמן עבודה</dt><dd className="inline-flex items-center gap-1 text-xl font-extrabold tabular-nums"><Clock size={16} strokeWidth={2} />{cur.seconds ? clock(cur.seconds) : "–"}</dd></div>
            </dl>
          </div>
          {(cur.strong.length > 0 || cur.weak.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-green-600/5 p-3"><p className="mb-1.5 text-sm font-bold text-green-700">חזק/ה ב</p><p className="flex flex-wrap gap-1.5">{cur.strong.length ? cur.strong.map((c) => <span key={c} className="rounded-full bg-green-600/15 px-2.5 py-0.5 text-sm text-green-800">{c}</span>) : <span className="text-sm text-muted">עוד אין</span>}</p></div>
              <div className="rounded-2xl bg-coral/5 p-3"><p className="mb-1.5 text-sm font-bold text-coral">כדאי לחזק</p><p className="flex flex-wrap gap-1.5">{cur.weak.length ? cur.weak.map((c) => <span key={c} className="rounded-full bg-coral/15 px-2.5 py-0.5 text-sm text-coral">{c}</span>) : <span className="text-sm text-muted">אין כרגע</span>}</p></div>
            </div>
          )}
          <div>
            <h3 className="mb-2 font-extrabold">פריט אחר פריט</h3>
            <ul className="flex flex-col divide-y divide-line">
              {data.items.map((it) => {
                const c = data.cells[cur.id][it.id];
                const l = lessonOf.get(it.lessonId);
                return (
                  <li key={it.id}>
                    <button className="flex w-full items-center gap-3 py-2 text-start text-sm hover:text-blue-dark" onClick={() => onItem(it)}>
                      <Cell cell={c} label={it.title} />
                      <span className="min-w-0 flex-1 truncate">{it.title}<span className="text-xs text-muted"> · {l ? `שיעור ${l.number}` : ""}</span></span>
                      {c.attempts > 0 && <span className="inline-flex items-center gap-0.5 text-xs text-muted" title="ניסיונות"><Repeat size={12} strokeWidth={2} />{c.attempts}</span>}
                      {c.seconds > 0 && <span className="text-xs text-muted">{clock(c.seconds)}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          {cur.open.length > 0 && (
            <div>
              <h3 className="mb-2 font-extrabold">תשובות פתוחות</h3>
              <ul className="flex flex-col gap-2">
                {cur.open.map((o, i) => (
                  <li key={i} className="rounded-2xl bg-page p-3 text-sm"><p className="text-xs text-muted">{o.itemTitle} · {o.q}</p><p className="mt-0.5 whitespace-pre-wrap">{o.response}</p></li>
                ))}
              </ul>
            </div>
          )}
        </article>
      )}
    </section>
  );
}

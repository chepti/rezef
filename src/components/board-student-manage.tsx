"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Pin, Star, X } from "lucide-react";

type ManageItem = { id: number; phase: string | null; isAssignment: boolean; featured: boolean; item: { title: string } };
type ManageLesson = { id: number; title: string; topicId: number | null; openedAt: string | null; items: ManageItem[] };
type ManageTopic = { id: number; name: string; color: string };

async function post(path: string, method: string, body: unknown) {
  const res = await fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? "השמירה נכשלה");
  }
}

// ניהול תצוגת התלמיד במקום אחד: אילו שיעורים פתוחים, מה מטלה, ומה מובלט בעמוד של כל שיעור.
export default function StudentManage({
  lessons,
  topics,
  onChanged,
  onClose,
}: {
  lessons: ManageLesson[];
  topics: ManageTopic[];
  onChanged: () => Promise<void> | void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const groups = useMemo(() => {
    const out: Array<{ key: string; name: string; color: string; lessons: ManageLesson[] }> = topics
      .map((t) => ({ key: String(t.id), name: t.name, color: t.color, lessons: lessons.filter((l) => l.topicId === t.id) }))
      .filter((g) => g.lessons.length > 0);
    const rest = lessons.filter((l) => l.topicId == null || !topics.some((t) => t.id === l.topicId));
    if (rest.length > 0) out.push({ key: "none", name: "בלי נושא", color: "var(--muted)", lessons: rest });
    return out;
  }, [lessons, topics]);

  const openCount = lessons.filter((l) => l.openedAt).length;

  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await job();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  const toggle = (ids: number[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const setOpen = (ids: number[], open: boolean) => {
    if (ids.length === 0) return;
    void run(async () => {
      await post("/api/lessons/open-many", "POST", { lessonIds: ids, open });
      setPicked(new Set());
    });
  };

  const patchItem = (id: number, patch: { isAssignment?: boolean; featured?: boolean }) => void run(() => post(`/api/lesson-items/${id}`, "PATCH", patch));

  const picks = [...picked];

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-ink/40 p-4 sm:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-3xl rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-label="ניהול תצוגת תלמיד">
        <div className="mb-4 flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-extrabold">ניהול תצוגת תלמיד</h2>
            <p className="text-sm text-muted tabular-nums">
              {openCount} מתוך {lessons.length} שיעורים פתוחים לתלמידים
            </p>
          </div>
          <button type="button" className="btn-icon shrink-0" aria-label="סגירה" onClick={onClose}>
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-page p-2">
          <button type="button" className="btn btn-ghost" onClick={() => toggle(lessons.map((l) => l.id), picked.size < lessons.length)}>
            {picked.size < lessons.length ? "בחירת כל השיעורים" : "ניקוי בחירה"}
          </button>
          <span className="text-sm text-muted tabular-nums">{picks.length > 0 ? `${picks.length} נבחרו` : "בחרו שיעורים כדי לפתוח או להסתיר אותם יחד"}</span>
          <div className="ms-auto flex gap-2">
            <button type="button" className="btn btn-primary" disabled={busy || picks.length === 0} onClick={() => setOpen(picks, true)}>
              <Eye size={16} strokeWidth={2} /> פתיחה לתלמידים
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy || picks.length === 0} onClick={() => setOpen(picks, false)}>
              <EyeOff size={16} strokeWidth={2} /> הסתרה
            </button>
          </div>
        </div>
        {error && (
          <p className="mb-2 text-sm text-coral" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-5">
          {groups.map((g) => {
            const ids = g.lessons.map((l) => l.id);
            const allPicked = ids.every((id) => picked.has(id));
            return (
              <section key={g.key}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ background: g.color }} aria-hidden />
                  <h3 className="font-extrabold">{g.name}</h3>
                  <button type="button" className="ms-2 text-sm text-blue-dark underline" onClick={() => toggle(ids, !allPicked)}>
                    {allPicked ? "ביטול בחירת הנושא" : "בחירת כל הנושא"}
                  </button>
                </div>
                <ul className="flex flex-col gap-2">
                  {g.lessons.map((l) => {
                    const isOpen = Boolean(l.openedAt);
                    return (
                      <li key={l.id} className={`rounded-2xl border p-3 ${isOpen ? "border-blue/40 bg-blue-soft/40" : "border-line"}`}>
                        <div className="flex items-center gap-3">
                          <input type="checkbox" className="h-5 w-5 shrink-0 accent-blue" checked={picked.has(l.id)} onChange={(e) => toggle([l.id], e.target.checked)} aria-label={`בחירת השיעור ${l.title}`} />
                          <span className="min-w-0 flex-1 truncate font-bold">{l.title}</span>
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={isOpen}
                            title={isOpen ? "פתוח לתלמידים. לחצו להסתרה" : "מוסתר מהתלמידים. לחצו לפתיחה"}
                            onClick={() => setOpen([l.id], !isOpen)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                              isOpen ? "border-blue bg-blue text-white" : "border-line bg-white text-muted hover:border-blue"
                            }`}
                          >
                            {isOpen ? <Eye size={15} strokeWidth={2} /> : <EyeOff size={15} strokeWidth={2} />}
                            {isOpen ? "פתוח" : "מוסתר"}
                          </button>
                        </div>
                        {l.items.length > 0 && (
                          <ul className="mt-2 flex flex-col gap-1 ps-8">
                            {l.items.map((li) => {
                              const hidden = li.phase === "רקע";
                              return (
                                <li key={li.id} className={`flex items-center gap-2 rounded-xl px-2 py-1 ${hidden ? "opacity-50" : "hover:bg-page"}`}>
                                  <span className="min-w-0 flex-1 truncate text-sm" title={hidden ? "פריטי רקע לא מוצגים לתלמידים" : undefined}>
                                    {li.item.title}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busy || hidden}
                                    aria-pressed={li.isAssignment}
                                    title={li.isAssignment ? "מטלה: התלמידים מגישים. לחצו לביטול" : "סימון כמטלה"}
                                    onClick={() => patchItem(li.id, { isAssignment: !li.isAssignment })}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                                      li.isAssignment ? "border-orange/50 bg-orange/10 text-orange" : "border-line bg-white text-muted hover:border-orange"
                                    }`}
                                  >
                                    <Pin size={13} strokeWidth={2} /> מטלה
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy || hidden}
                                    aria-pressed={li.featured}
                                    title={li.featured ? "מובלט בעמוד התלמיד. לחצו לביטול" : "הבלטה: כרטיס גדול וראשון בעמוד התלמיד"}
                                    onClick={() => patchItem(li.id, { featured: !li.featured })}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                                      li.featured ? "border-blue bg-blue text-white" : "border-line bg-white text-muted hover:border-blue"
                                    }`}
                                  >
                                    <Star size={13} strokeWidth={2} /> מובלט
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {lessons.length === 0 && <p className="text-sm text-muted">עדיין אין שיעורים בקבוצה.</p>}
        </div>
      </div>
    </div>
  );
}

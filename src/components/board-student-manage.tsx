"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Eye, EyeOff, Pin, Star, X } from "lucide-react";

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

// ניהול תצוגת התלמיד במקום אחד. כל נושא הוא שורה מתקפלת עם עיגול לכל שיעור (ירוק עם עין = פתוח לתלמידים),
// ובפתיחת הנושא רואים את השיעורים והפריטים שלהם: מה מטלה ומה מובלט.
export default function StudentManage({
  lessons,
  topics,
  currentTopicId,
  onChanged,
  onClose,
}: {
  lessons: ManageLesson[];
  topics: ManageTopic[];
  currentTopicId?: number | null;
  onChanged: () => Promise<void> | void;
  onClose: () => void;
}) {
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

  // נפתח כברירת מחדל הנושא הנוכחי של המורה, ואם אין כזה הנושא הראשון.
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => {
    const current = groups.find((g) => g.key === String(currentTopicId)) ?? groups[0];
    return new Set(current ? [current.key] : []);
  });
  const toggleKey = (key: string) =>
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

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

  const setOpen = (ids: number[], open: boolean) => {
    if (ids.length === 0) return;
    void run(() => post("/api/lessons/open-many", "POST", { lessonIds: ids, open }));
  };

  const patchItem = (id: number, patch: { isAssignment?: boolean; featured?: boolean }) => void run(() => post(`/api/lesson-items/${id}`, "PATCH", patch));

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

        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-page p-2">
          <span className="ps-2 text-sm text-muted">כל השיעורים:</span>
          <button type="button" className="btn btn-primary" disabled={busy || openCount === lessons.length} onClick={() => setOpen(lessons.map((l) => l.id), true)}>
            <Eye size={16} strokeWidth={2} /> פתיחה לתלמידים
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy || openCount === 0} onClick={() => setOpen(lessons.map((l) => l.id), false)}>
            <EyeOff size={16} strokeWidth={2} /> הסתרה
          </button>
          <button type="button" className="btn btn-ghost ms-auto" onClick={() => setOpenKeys(openKeys.size === groups.length ? new Set() : new Set(groups.map((g) => g.key)))}>
            {openKeys.size === groups.length ? "קיפול הכל" : "פתיחת כל הנושאים"}
          </button>
        </div>
        {error && (
          <p className="mb-2 text-sm text-coral" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2.5">
          {groups.map((g) => {
            const ids = g.lessons.map((l) => l.id);
            const opened = g.lessons.filter((l) => l.openedAt).length;
            const expanded = openKeys.has(g.key);
            return (
              <section key={g.key} className={`rounded-2xl border transition ${expanded ? "border-blue/40" : "border-line"}`}>
                {/* שורת הנושא: שם, עיגולי השיעורים וסימון מה פתוח */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                  <button type="button" className="flex min-w-0 items-center gap-2 text-start" aria-expanded={expanded} onClick={() => toggleKey(g.key)}>
                    <ChevronDown size={18} strokeWidth={2} className={`shrink-0 text-muted transition ${expanded ? "" : "-rotate-90"}`} />
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: g.color }} aria-hidden />
                    <span className="truncate font-extrabold">{g.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted">
                      {opened} מתוך {g.lessons.length} פתוחים
                    </span>
                  </button>

                  <ol className="flex flex-wrap items-center gap-1.5" aria-label={`שיעורי ${g.name}`}>
                    {g.lessons.map((l, i) => {
                      const isOpen = Boolean(l.openedAt);
                      return (
                        <li key={l.id} className="relative">
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={isOpen}
                            data-tip={`${l.title}: ${isOpen ? "פתוח לתלמידים. לחצו להסתרה" : "מוסתר. לחצו לפתיחה"}`}
                            onClick={() => setOpen([l.id], !isOpen)}
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular-nums transition ${
                              isOpen ? "text-white shadow-sm" : "bg-line text-muted hover:bg-line/70"
                            }`}
                            style={isOpen ? { background: g.color } : undefined}
                          >
                            {i + 1}
                          </button>
                          {isOpen && (
                            <span className="pointer-events-none absolute -bottom-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full bg-green-600 text-white ring-2 ring-white">
                              <Eye size={9} strokeWidth={2.5} />
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>

                  <div className="ms-auto flex gap-1.5">
                    <button type="button" className="btn btn-ghost !py-1 text-sm" disabled={busy || opened === g.lessons.length} onClick={() => setOpen(ids, true)}>
                      <Eye size={14} strokeWidth={2} /> פתיחת הנושא
                    </button>
                    <button type="button" className="btn btn-ghost !py-1 text-sm" disabled={busy || opened === 0} onClick={() => setOpen(ids, false)}>
                      <EyeOff size={14} strokeWidth={2} /> הסתרה
                    </button>
                  </div>
                </div>

                {/* פירוט הנושא: כל שיעור עם הפריטים שלו */}
                {expanded && (
                  <ul className="flex flex-col gap-2 border-t border-line p-3">
                    {g.lessons.map((l, i) => {
                      const isOpen = Boolean(l.openedAt);
                      return (
                        <li key={l.id} className={`rounded-2xl border p-3 ${isOpen ? "border-blue/40 bg-blue-soft/40" : "border-line"}`}>
                          <div className="flex items-center gap-3">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums text-white" style={{ background: g.color }}>
                              {i + 1}
                            </span>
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
                            <ul className="mt-2 flex flex-col gap-1 ps-9">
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
                )}
              </section>
            );
          })}
          {lessons.length === 0 && <p className="text-sm text-muted">עדיין אין שיעורים בקבוצה.</p>}
        </div>
      </div>
    </div>
  );
}

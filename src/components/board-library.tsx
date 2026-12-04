"use client";

import { useEffect, useState } from "react";
import { BookCopy, ChevronDown, ChevronUp } from "lucide-react";

type Template = { groupId: number; name: string; className: string | null; teacherName: string; topics: number; lessons: number };
type Preview = { groupId: number; name: string; topics: Array<{ name: string; lessons: Array<{ title: string; kind: string; hours: string | null }> }> };

// החלת פריסה מהספרייה על הקבוצה: בחירה, תצוגה מקדימה של הנושאים והשיעורים, והעתקה נקייה.
export default function LibraryPicker({ groupId, onApplied }: { groupId: number; onApplied: () => void }) {
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [openTopic, setOpenTopic] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!open || templates !== null) return;
    fetch("/api/library")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { templates?: Template[] } | null) => setTemplates((d?.templates ?? []).filter((t) => t.groupId !== groupId)))
      .catch(() => setTemplates([]));
  }, [open, templates, groupId]);

  useEffect(() => {
    if (!chosen) return;
    fetch(`/api/library?preview=${chosen}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Preview | null) => setPreview(d))
      .catch(() => setPreview(null));
  }, [chosen]);

  async function apply() {
    if (!chosen) return;
    setBusy(true);
    setMessage("");
    const res = await fetch(`/api/groups/${groupId}/apply-template`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ template: chosen }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMessage(body.error ?? "ההחלה נכשלה");
      return;
    }
    setMessage(`נוספו ${body.topics} נושאים ו-${body.lessons} שיעורים${body.replaced ? "" : " בסוף הרצף"}.`);
    setChosen(null);
    setPreview(null);
    onApplied();
  }

  return (
    <section aria-label="פריסה מהספרייה" className="lg:col-span-2 rounded-2xl bg-page p-3">
      <button type="button" className="flex w-full items-center gap-2 text-start font-medium" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <BookCopy size={18} strokeWidth={2} className="text-blue-dark" />
        החלת פריסה מהספרייה
        <span className="ms-auto text-muted">{open ? <ChevronUp size={16} strokeWidth={2} /> : <ChevronDown size={16} strokeWidth={2} />}</span>
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-3 text-sm">
          <p className="text-muted">
            הנושאים, השיעורים והרקע למורה מועתקים אלייך, בלי פריטי מדיה. ברצף חדש וריק הפריסה מחליפה אותו, ואחרת היא נוספת בסוף. תאריכי השיעורים מחושבים מתחילת השנה, ו&quot;אנחנו כאן&quot; מזיז אותם.
          </p>
          {templates === null ? (
            <p className="text-muted">טוענים…</p>
          ) : templates.length === 0 ? (
            <p className="text-muted">אין עדיין פריסות בספרייה.</p>
          ) : (
            <select className="field" value={chosen ?? ""} onChange={(e) => setChosen(e.target.value ? Number(e.target.value) : null)} aria-label="בחירת פריסה">
              <option value="">בחירת פריסה</option>
              {templates.map((t) => (
                <option key={t.groupId} value={t.groupId}>
                  {t.name} · {t.topics} נושאים · {t.lessons} שבועות · {t.teacherName}
                </option>
              ))}
            </select>
          )}
          {preview && preview.groupId === chosen && (
            <ol className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-xl bg-white p-2">
              {preview.topics.map((t, i) => (
                <li key={i}>
                  <button type="button" className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-start hover:bg-blue-soft" onClick={() => setOpenTopic(openTopic === i ? null : i)}>
                    <span className="font-medium">{t.name}</span>
                    <span className="ms-auto shrink-0 text-xs text-muted">{t.lessons.length} שבועות</span>
                  </button>
                  {openTopic === i && (
                    <ul className="ms-4 flex flex-col gap-0.5 py-1 text-muted">
                      {t.lessons.map((l, j) => (
                        <li key={j}>
                          {l.title}
                          {l.kind === "extension" && <span className="ms-1.5 rounded-full bg-page px-2 text-[0.7rem]">הרחבה</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
          {chosen && (
            <button type="button" className="btn btn-primary self-start" disabled={busy} onClick={apply}>
              {busy ? "מחילים…" : "החלת הפריסה"}
            </button>
          )}
          {message && <p role="status">{message}</p>}
        </div>
      )}
    </section>
  );
}

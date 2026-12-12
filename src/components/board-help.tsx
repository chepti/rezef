"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, LifeBuoy, RotateCcw, X } from "lucide-react";

type HelpRow = {
  id: number;
  nickname: string;
  lessonItemId: number;
  itemTitle: string;
  lessonTitle: string;
  helpNote: string;
  answer: string;
  rating: number | null;
  resolvedAt: string | null;
  updatedAt: string;
};

const RATING = ["", "היה קל", "היה בסדר", "היה קשה"];

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `לפני ${Math.max(1, mins)} דק׳`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `לפני ${hours} שעות`;
  const days = Math.round(hours / 24);
  return days === 1 ? "אתמול" : `לפני ${days} ימים`;
}

// תיבת הבקשות של הקבוצה: מי ביקש עזרה, על איזה פריט ומה כתב. "טופל" מסמן שהמורה טיפלה, והתלמיד רואה זאת.
export default function HelpDialog({ groupId, onClose, onChanged }: { groupId: number; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<{ open: HelpRow[]; resolved: HelpRow[] } | null>(null);
  const [error, setError] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    fetch(`/api/groups/${groupId}/help`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { open: HelpRow[]; resolved: HelpRow[] }) => setData(d))
      .catch(() => setError("לא הצלחנו לטעון את הבקשות"));
  }, [groupId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function resolve(row: HelpRow, resolved: boolean) {
    setBusy(row.id);
    setError("");
    try {
      const res = await fetch(`/api/submissions/${row.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ helpResolved: resolved }),
      });
      if (!res.ok) throw new Error();
      load();
      onChanged();
    } catch {
      setError("הפעולה נכשלה. נסו שוב");
    } finally {
      setBusy(null);
    }
  }

  function Card({ row }: { row: HelpRow }) {
    const done = Boolean(row.resolvedAt);
    return (
      <li className={`rounded-2xl border p-3 ${done ? "border-line opacity-75" : "border-coral/50 bg-coral/5"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{row.nickname}</span>
          <span className="text-xs text-muted tabular-nums">{ago(row.updatedAt)}</span>
          {row.rating ? <span className="rounded-full bg-page px-2.5 py-0.5 text-xs text-muted">{RATING[row.rating]}</span> : null}
          <button
            type="button"
            className={`ms-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${
              done ? "border-line text-muted hover:border-blue" : "border-green-600 bg-green-600 text-white hover:bg-green-700"
            }`}
            disabled={busy === row.id}
            onClick={() => resolve(row, !done)}
          >
            {done ? <RotateCcw size={14} strokeWidth={2} /> : <Check size={14} strokeWidth={2} />}
            {done ? "החזרה לפתוח" : "טופל"}
          </button>
        </div>
        <p className="mt-1 text-sm text-muted">
          {row.itemTitle} · {row.lessonTitle}
        </p>
        {row.helpNote ? (
          <p className="mt-2 whitespace-pre-wrap rounded-xl bg-white px-3 py-2 text-sm">{row.helpNote}</p>
        ) : (
          <p className="mt-2 text-sm text-muted">לא פירט/ה איזו עזרה.</p>
        )}
        {row.answer && <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap rounded-xl bg-page px-3 py-2 text-xs text-muted">התשובה שלו/ה: {row.answer}</p>}
      </li>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-ink/40 p-4 sm:p-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-label="בקשות עזרה">
        <div className="mb-3 flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              <LifeBuoy size={20} strokeWidth={2} className="text-coral" /> בקשות עזרה
            </h2>
            {data && <p className="text-sm text-muted tabular-nums">{data.open.length} פתוחות</p>}
          </div>
          <button type="button" className="btn-icon shrink-0" aria-label="סגירה" onClick={onClose}>
            <X size={18} strokeWidth={2} />
          </button>
        </div>
        {error && <p className="mb-2 text-sm text-coral">{error}</p>}
        {!data && !error && <p className="text-sm text-muted">טוענים…</p>}
        {data && data.open.length === 0 && <p className="rounded-2xl bg-page px-4 py-6 text-center text-muted">אין בקשות פתוחות. כשתלמיד יבקש עזרה במטלה, זה יופיע כאן.</p>}
        <ul className="flex flex-col gap-2">
          {data?.open.map((r) => (
            <Card key={r.id} row={r} />
          ))}
        </ul>
        {data && data.resolved.length > 0 && (
          <div className="mt-4">
            <button type="button" className="text-sm text-blue-dark underline" onClick={() => setShowResolved((v) => !v)}>
              {showResolved ? "הסתרת בקשות שטופלו" : `בקשות שטופלו (${data.resolved.length})`}
            </button>
            {showResolved && (
              <ul className="mt-2 flex flex-col gap-2">
                {data.resolved.map((r) => (
                  <Card key={r.id} row={r} />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

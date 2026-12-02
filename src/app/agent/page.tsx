"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bot, Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { AGENT_SYSTEM_PROMPT } from "@/lib/agent-prompt";

type KeyRow = { id: number; label: string; prefix: string; lastUsedAt: string | null; createdAt: string };

const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" }) : "עוד לא נעשה בו שימוש");

export default function AgentPage() {
  const [keys, setKeys] = useState<KeyRow[] | null>(null);
  const [auth, setAuth] = useState(true);
  const [label, setLabel] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/agent-keys");
    if (r.status === 401) return setAuth(false);
    if (r.ok) setKeys(((await r.json()) as { keys: KeyRow[] }).keys);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    setError("");
    const r = await fetch("/api/agent-keys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ label }) });
    const d = (await r.json()) as { key?: string; error?: string };
    if (!r.ok || !d.key) return setError(d.error ?? "לא הצלחנו ליצור מפתח");
    setFresh(d.key);
    setLabel("");
    void load();
  }

  async function revoke(id: number) {
    if (!confirm("לבטל את המפתח? סוכן שמשתמש בו יפסיק לעבוד מיד.")) return;
    await fetch(`/api/agent-keys/${id}`, { method: "DELETE" });
    void load();
  }

  async function copy(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setError("ההעתקה נכשלה. אפשר לסמן ולהעתיק ידנית.");
    }
  }

  if (!auth)
    return (
      <div className="mx-auto max-w-2xl px-5 py-10">
        <p className="rounded-2xl border border-line bg-white p-6">כדי ליצור מפתח סוכן צריך להתחבר כמורה. <a href="/api/auth/start" className="font-bold text-blue-dark underline">כניסת מורים</a></p>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-5 py-10">
      <header>
        <h1 className="flex items-center gap-3 text-3xl font-extrabold">
          <Bot size={28} strokeWidth={2} /> חיבור סוכן
        </h1>
        <p className="mt-2 text-muted">
          מפתח סוכן נותן לבוט (למשל Claude או ChatGPT) לעבוד על הקבוצות שלכם דרך ממשק ייעודי: להוסיף נושאים, שיעורים וקישורים, לתייג ולארגן. הסוכן מקבל את ההרשאות שלכם בלבד, ואפשר לבטל את המפתח בכל רגע.
        </p>
      </header>

      <section className="space-y-3 rounded-2xl border border-line bg-white p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <KeyRound size={18} strokeWidth={2} /> מפתחות
        </h2>
        {fresh && (
          <div className="space-y-2 rounded-2xl bg-blue-soft p-4">
            <p className="text-sm font-bold">המפתח החדש. הוא מוצג פעם אחת בלבד, אז כדאי להעתיק אותו עכשיו:</p>
            <div className="flex items-center gap-2">
              <code dir="ltr" className="min-w-0 flex-1 overflow-x-auto rounded-xl bg-white px-3 py-2 text-sm">{fresh}</code>
              <button type="button" className="btn btn-primary !py-1.5" onClick={() => copy(fresh, "key")}>
                {copied === "key" ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={2} />} העתקה
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={60}
            placeholder="שם למפתח (למשל: Claude במחשב)"
            aria-label="שם למפתח"
            className="min-w-0 flex-1 rounded-full border border-line px-4 py-2"
          />
          <button type="button" className="btn btn-primary" onClick={create}>
            <Plus size={16} strokeWidth={2} /> מפתח חדש
          </button>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <ul className="divide-y divide-line">
          {keys?.length === 0 && <li className="py-3 text-sm text-muted">עוד אין מפתחות.</li>}
          {keys?.map((k) => (
            <li key={k.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{k.label || "ללא שם"}</p>
                <p className="text-xs text-muted">
                  <span dir="ltr">{k.prefix}…</span> · נוצר {fmt(k.createdAt)} · שימוש אחרון: {fmt(k.lastUsedAt)}
                </p>
              </div>
              <button type="button" className="btn btn-ghost !px-3 !py-1.5" title="ביטול המפתח" aria-label={`ביטול המפתח ${k.label}`} onClick={() => revoke(k.id)}>
                <Trash2 size={16} strokeWidth={2} /> ביטול
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3 rounded-2xl border border-line bg-white p-5">
        <h2 className="text-lg font-bold">הנחיה מוכנה לסוכן</h2>
        <p className="text-sm text-muted">מדביקים בתחילת השיחה עם הסוכן, ואחריה את המפתח ואת המשימה.</p>
        <pre dir="rtl" className="overflow-x-auto whitespace-pre-wrap rounded-2xl bg-page p-4 text-sm leading-relaxed">{AGENT_SYSTEM_PROMPT}</pre>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => copy(AGENT_SYSTEM_PROMPT, "prompt")}>
            {copied === "prompt" ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={2} />} העתקת ההנחיה
          </button>
          <a className="btn btn-ghost" href="/api/agent?action=help" target="_blank" rel="noreferrer">החוזה המלא (JSON)</a>
          <Link className="btn btn-ghost" href="/help#agent">עזרה</Link>
        </div>
      </section>
    </div>
  );
}

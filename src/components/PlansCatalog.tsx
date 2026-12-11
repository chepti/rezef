"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useDialog } from "./dialog";
import { ArrowRight, CalendarRange, Plus, Search } from "lucide-react";

type Card = {
  id: number;
  title: string;
  description: string;
  subject: string | null;
  grade: string | null;
  sector: string | null;
  textbook: string | null;
  status: string;
  topics: number;
  lessons: number;
};
type Facets = { subject: string[]; grade: string[]; sector: string[]; textbook: string[] };

const FILTERS: Array<{ key: keyof Facets; label: string }> = [
  { key: "subject", label: "תחום דעת" },
  { key: "grade", label: "שכבה" },
  { key: "sector", label: "מגזר" },
  { key: "textbook", label: "ספר לימוד מלווה" },
];

// פס איור בצד כל פריסה: לפי תחום הדעת, ובגוון שמתאים לגיל (א-ג, ד-ו, ז ומעלה).
const STRIP_KEYS: Array<[RegExp, string]> = [
  [/מדעי המחשב|מחשב/, "cs"],
  [/מדע|טכנולוג|פיזיקה|כימיה|ביולוגיה/, "science"],
  [/תנ"ך|תנך/, "tanakh"],
  [/תושב"ע|תושבע|משנה|תלמוד/, "toshba"],
  [/עברית|לשון/, "hebrew"],
  [/מתמטיקה|חשבון|גאומטריה/, "math"],
  [/אנגלית/, "english"],
  [/ערבית/, "arabic"],
  [/היסטוריה/, "history"],
  [/גאוגרפיה|גיאוגרפיה/, "geography"],
  [/ספרות/, "literature"],
  [/אזרחות|מולדת|חברה/, "civics"],
  [/אמנות|ציור|תיאטרון|קולנוע/, "art"],
  [/מוסיקה|מוזיקה/, "music"],
  [/חינוך גופני|ספורט/, "pe"],
];
function stripFor(subject: string | null, grade: string | null): string {
  const key = STRIP_KEYS.find(([re]) => re.test(subject ?? ""))?.[1] ?? "culture";
  const n = "אבגדהוזחט".indexOf((grade ?? "").replace(/[^א-ט]/g, "")[0] ?? "") + 1;
  const band = n >= 7 ? "c" : n >= 4 ? "b" : "a";
  return `/plan-strips/${key}-${band}.jpg`;
}

// קטלוג הפריסות השנתיות: סינון לפי תחום דעת ושכבה, ובמידת הצורך מגזר וספר לימוד.
export default function PlansCatalog() {
  const router = useRouter();
  const dialog = useDialog();
  const params = useSearchParams();
  const group = params.get("group");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ plans: Card[]; facets: Facets } | null>(null);
  const [error, setError] = useState("");
  const [isEditor, setIsEditor] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { teacher?: { isEditor?: boolean; isAdmin?: boolean } } | null) => setIsEditor(Boolean(d?.teacher?.isEditor || d?.teacher?.isAdmin)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) qs.set(k, v);
    if (q.trim()) qs.set("q", q.trim());
    const handle = setTimeout(
      () => {
        fetch(`/api/plans?${qs}`)
          .then(async (r) => {
            if (r.status === 401) throw new Error("צריך להתחבר כדי לראות את הקטלוג");
            if (!r.ok) throw new Error("לא הצלחנו לטעון את הקטלוג");
            return r.json();
          })
          .then((d) => {
            setData(d);
            setError("");
          })
          .catch((e: Error) => setError(e.message));
      },
      q ? 250 : 0,
    );
    return () => clearTimeout(handle);
  }, [filters, q]);

  async function createPlan() {
    const title = await dialog.prompt({ title: "פריסה חדשה בקטלוג", label: "שם הפריסה", confirmLabel: "יצירה" });
    if (!title) return;
    const res = await fetch("/api/plans", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: title.trim(), subject: filters.subject || null, grade: filters.grade || null }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setError(body.error ?? "היצירה נכשלה");
    router.push(`/plans/${body.id}`);
  }

  const withGroup = group ? `?group=${group}` : "";
  const filtered = q || Object.values(filters).some(Boolean);

  return (
    <div className="mx-auto max-w-6xl px-5 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link href={group ? `/g/${group}` : "/"} className="btn btn-ghost !py-1.5" aria-label="חזרה">
          <ArrowRight size={18} strokeWidth={2} /> חזרה
        </Link>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold">
          <CalendarRange size={24} strokeWidth={2} className="text-blue-dark" /> פריסות שנתיות
        </h1>
        {isEditor && (
          <button type="button" className="btn btn-ghost ms-auto" onClick={createPlan} data-tip="הוספת פריסה חדשה לקטלוג (למי שיש הרשאת עריכת פריסות)">
            <Plus size={16} strokeWidth={2} /> פריסה חדשה
          </button>
        )}
      </div>
      <p className="mb-4 text-sm text-muted">
        בוחרים פריסה, משנים אותה לפי הצורך, ומפעילים: הנושאים, כותרות השיעורים והחומר היבש לכל שיעור נכנסים לרצף שלך.
      </p>

      <div className="mb-5 flex flex-wrap items-center gap-2" role="search">
        {FILTERS.map(({ key, label }) => {
          const options = data?.facets[key] ?? [];
          // מגזר וספר מלווה מופיעים רק כשיש מה לבחור
          if (!options.length && !filters[key]) return null;
          return (
            <select
              key={key}
              className="field !w-auto !rounded-full"
              aria-label={label}
              value={filters[key] ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.value }))}
            >
              <option value="">{label}</option>
              {options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          );
        })}
        <label className="relative">
          <Search size={16} strokeWidth={2} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field !w-52 !rounded-full !ps-9" placeholder="חיפוש" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש פריסה" />
        </label>
        {filtered && (
          <button
            type="button"
            className="btn btn-ghost !py-1.5"
            onClick={() => {
              setFilters({});
              setQ("");
            }}
          >
            ניקוי
          </button>
        )}
      </div>

      {error && (
        <p className="text-coral" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="text-muted">טוענים…</p>}
      {data && data.plans.length === 0 && <p className="text-muted">אין פריסות שמתאימות לסינון.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data?.plans.map((p) => (
          <li key={p.id}>
            <Link href={`/plans/${p.id}${withGroup}`} className="relative flex h-full flex-col gap-2 overflow-hidden rounded-2xl border border-line bg-white p-4 ps-[5.25rem] transition hover:border-blue hover:shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={stripFor(p.subject, p.grade)} alt="" aria-hidden="true" loading="lazy" className="absolute inset-y-0 start-0 h-full w-16 object-cover" />
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[p.subject, p.grade && `כיתה ${p.grade}`, p.sector, p.textbook].filter(Boolean).map((t) => (
                  <span key={t as string} className="rounded-full bg-blue-soft px-2.5 py-0.5 text-blue-dark">
                    {t}
                  </span>
                ))}
                {p.status === "draft" && <span className="rounded-full bg-page px-2.5 py-0.5 text-muted">טיוטה</span>}
              </div>
              <h2 className="text-lg font-bold leading-snug">{p.title}</h2>
              {p.description && <p className="line-clamp-3 text-sm text-muted">{p.description}</p>}
              <p className="mt-auto pt-1 text-sm text-muted">
                {p.topics} נושאים · {p.lessons} שיעורים
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

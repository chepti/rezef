"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, CircleHelp, ClipboardCheck, FolderPlus, KeyRound, Layers, LifeBuoy, LockOpen, Plus, Settings, UsersRound } from "lucide-react";
import TagInput from "./tag-input";
import Tour, { startTour } from "./Tour";
import { DASHBOARD_TOUR } from "@/lib/tours";

type Group = {
  id: number;
  name: string;
  className: string | null;
  subjectName: string | null;
  tags: string[];
  schoolYear: string;
  joinCode: string;
  createdAt?: string;
};

type Template = { groupId: number; name: string; className: string | null; teacherName: string; topics: number; lessons: number };

type GroupStat = {
  students: number;
  lessons: number;
  openLessons: number;
  assignments: number;
  submissions: number;
  submissions7: number;
  helpRequests: number;
  lastActivity: string | null;
};

type Stats = {
  byGroup: Record<string, GroupStat>;
  totals: Omit<GroupStat, "lastActivity">;
};

// טבעת התקדמות קטנה: המספר באמצע, והקשת מראה כמה מתוך הסך.
function Ring({ value, max, color, label, tip }: { value: number; max: number; color: string; label: string; tip: string }) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const frac = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className="flex flex-col items-center text-center gap-1.5" data-tip={tip}>
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${frac * c} ${c}`}
          transform="rotate(-90 32 32)"
        />
        <text x="32" y="37" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--ink)">
          {value}
        </text>
      </svg>
      <span className="text-xs text-muted leading-tight">{label}</span>
    </div>
  );
}

// תיקייה: לשונית בפינת ההתחלה וגוף מעוגל. התיקייה הפעילה ביותר צבועה בכחול המותג, השאר לבנות.
function Folder({ g, s, active }: { g: Group; s: GroupStat | undefined; active: boolean }) {
  const tone = active ? "bg-blue border-blue text-white" : "bg-white border-line text-ink";
  const chip = active ? "bg-white/20 text-white" : "bg-blue-soft text-blue-dark";
  const fact = active ? "text-white/90" : "text-muted";
  return (
    <Link href={`/g/${g.id}`} className="group relative block pt-8 transition-transform hover:-translate-y-1">
      <span
        className={`absolute top-0 start-0 h-9 min-w-24 px-4 rounded-t-2xl border border-b-0 text-xs flex items-center ${tone} ${active ? "text-white/90" : "text-muted"}`}
      >
        {g.schoolYear}
      </span>
      <div className={`relative -mt-px rounded-3xl rounded-ss-lg border shadow-sm group-hover:shadow-md transition-shadow p-5 flex flex-col gap-3 min-h-44 ${tone}`}>
        <h2 className="text-xl font-bold leading-snug">{g.name}</h2>
        {(g.className || g.subjectName) && (
          <div className="flex flex-wrap gap-2 text-xs">
            {g.className && <span className={`rounded-full px-3 py-1 ${chip}`}>כיתה {g.className}</span>}
            {g.subjectName && <span className={`rounded-full px-3 py-1 ${chip}`}>{g.subjectName}</span>}
          </div>
        )}
        {s && (
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm ${fact}`}>
            <span className="inline-flex items-center gap-1.5" data-tip="תלמידים שהצטרפו עם הקוד">
              <UsersRound size={15} strokeWidth={2} /> {s.students}
            </span>
            <span className="inline-flex items-center gap-1.5" data-tip="שיעורים ברצף">
              <BookOpen size={15} strokeWidth={2} /> {s.lessons}
            </span>
            <span className="inline-flex items-center gap-1.5" data-tip="שיעורים שפתוחים לתלמידים">
              <LockOpen size={15} strokeWidth={2} /> {s.openLessons}
            </span>
            {s.submissions > 0 && (
              <span className="inline-flex items-center gap-1.5" data-tip="הגשות של תלמידים">
                <ClipboardCheck size={15} strokeWidth={2} /> {s.submissions} הגשות
              </span>
            )}
            {s.helpRequests > 0 && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${active ? "bg-white text-coral" : "bg-coral/10 text-coral"}`}
                data-tip="תלמידים שביקשו עזרה ועוד לא קיבלו מענה"
              >
                <LifeBuoy size={14} strokeWidth={2} /> {s.helpRequests} ביקשו עזרה
              </span>
            )}
          </div>
        )}
        <span className={`mt-auto inline-flex items-center gap-1.5 text-sm font-medium ${active ? "text-white" : "text-blue-dark"}`}>
          לרצף <ArrowLeft size={16} strokeWidth={2} className="transition-transform group-hover:-translate-x-1" />
        </span>
      </div>
    </Link>
  );
}

// הפעילה ביותר ראשונה (ולכן צבועה); בלי נתונים נשמר הסדר מהשרת.
function sortGroups(groups: Group[], stats: Stats | null): Group[] {
  if (!stats) return groups;
  const at = (g: Group) => stats.byGroup[g.id]?.lastActivity ?? g.createdAt ?? "";
  return [...groups].sort((a, b) => (at(b) > at(a) ? 1 : at(b) < at(a) ? -1 : 0));
}

export default function Dashboard() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [className, setClassName] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loggedOut, setLoggedOut] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [notice, setNotice] = useState("");
  const [terms, setTerms] = useState<{ classes: string[]; subjects: string[] }>({ classes: [], subjects: [] });
  // ספריית הפריסות: נטענת כשפותחים את טופס הקבוצה החדשה.
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [templateId, setTemplateId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!creating || templates !== null) return;
    fetch("/api/library")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { templates?: Template[] } | null) => setTemplates(d?.templates ?? []))
      .catch(() => setTemplates([]));
  }, [creating, templates]);

  useEffect(() => {
    // הרשימות מגיעות מחומר פתוח עצמו, כדי שהמחסן והתיוג האוטומטי יתאימו למונחים האמיתיים.
    fetch("/api/taxonomies")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setTerms(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    // כפתור הניהול מופיע רק למנהלת. ההרשאה נבדקת שוב בשרת בכל פעולה.
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { teacher?: { isAdmin?: boolean } } | null) => setIsAdmin(Boolean(d?.teacher?.isAdmin)))
      .catch(() => {});
    fetch("/api/public-settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { teacherNotice?: string } | null) => d?.teacherNotice && setNotice(d.teacherNotice))
      .catch(() => {});
  }, []);

  async function load() {
    // הנתונים הסטטיסטיים מגיעים במקביל; אם נכשלו, התיקיות מוצגות בלי המספרים.
    const statsReq = fetch("/api/groups/stats")
      .then((r) => (r.ok ? (r.json() as Promise<Stats>) : null))
      .catch(() => null);
    const res = await fetch("/api/groups");
    if (res.status === 401) {
      setLoggedOut(true);
      setGroups([]);
      return;
    }
    if (!res.ok) {
      setError("לא הצלחנו לטעון את הקבוצות");
      setGroups([]);
      return;
    }
    setGroups((await res.json()).groups);
    setStats(await statsReq);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, className, subjectName, tags }),
    });
    if (!res.ok) {
      setBusy(false);
      setError("לא הצלחנו ליצור את הקבוצה");
      return;
    }
    if (templateId) {
      const { group } = (await res.json()) as { group: Group };
      const applied = await fetch(`/api/groups/${group.id}/apply-template`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ template: Number(templateId) }),
      });
      setBusy(false);
      if (applied.ok) {
        window.location.href = `/g/${group.id}`;
        return;
      }
      setError("הקבוצה נוצרה, אבל הפריסה לא הוחלה. אפשר להחיל אותה מתוך הרצף.");
    }
    setBusy(false);
    setTemplateId("");
    setName("");
    setClassName("");
    setSubjectName("");
    setTags([]);
    setCreating(false);
    await load();
  }

  if (loggedOut) {
    const failed = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("login_error");
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <h1 className="text-3xl font-extrabold mb-3">הרצף של חומר פתוח</h1>
        <p className="text-muted mb-8">נכנסים עם החשבון שלכם בחומר פתוח.</p>
        <a href="/api/auth/start" className="btn btn-primary">
          כניסה עם חומר פתוח
        </a>
        {failed && (
          <p className="text-coral mt-6">
            {typeof window !== "undefined" && new URLSearchParams(window.location.search).get("login_error") === "blocked"
              ? "הגישה לחשבון הזה הושעתה. אפשר לפנות למנהלת המערכת."
              : typeof window !== "undefined" && new URLSearchParams(window.location.search).get("login_error") === "closed"
                ? "ההרשמה למערכת סגורה כרגע. אפשר לפנות למנהלת המערכת."
                : "הכניסה לא הושלמה. אפשר לנסות שוב."}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-10">
      {groups !== null && <Tour id="dashboard" steps={DASHBOARD_TOUR} />}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold">הקבוצות שלי</h1>
          {groups && groups.length > 0 && <p className="text-muted mt-1">בוחרים קבוצה כדי להמשיך את הרצף שלה</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-icon bg-white border border-line !p-2.5" data-tip="סיור מודרך בדף" aria-label="סיור מודרך בדף" onClick={() => startTour("dashboard")}>
            <CircleHelp size={18} strokeWidth={2} />
          </button>
          <Link href="/teachers" className="btn btn-ghost" data-tour="teachers" data-tip="מורים ששיתפו רצף: צפייה, מעקב וקבלת הצעות מהם בזמן בנייה">
            <UsersRound size={16} strokeWidth={2} /> מורים
          </Link>
          {isAdmin && (
            <Link href="/admin" className="btn btn-ghost" data-tip="אזור ניהול: דומיינים, מורים, נתוני שימוש והגדרות">
              <Settings size={16} strokeWidth={2} /> ניהול
            </Link>
          )}
          <button className="btn btn-primary" data-tour="new-group" onClick={() => setCreating((v) => !v)}>
            <Plus size={18} strokeWidth={2} /> קבוצה חדשה
          </button>
        </div>
      </div>

      {creating && (
        <form onSubmit={create} className="bg-white border border-line rounded-3xl p-5 mb-8 grid gap-3 md:grid-cols-4">
          <input className="field md:col-span-2" placeholder="שם הקבוצה" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <select className="field" value={className} onChange={(e) => setClassName(e.target.value)} aria-label="כיתה">
            <option value="">כיתה</option>
            {terms.classes.map((c) => (
              <option key={c} value={c}>
                כיתה {c}
              </option>
            ))}
          </select>
          <select className="field" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} aria-label="תחום דעת">
            <option value="">תחום דעת</option>
            {terms.subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className="md:col-span-4">
            <p className="text-sm text-muted mb-1.5" data-tip="יישמרו כתגיות בפוסטים שתפרסמו מהרצף לחומר פתוח">
              תגיות נוספות
            </p>
            <TagInput value={tags} onChange={setTags} />
          </div>
          {templates && templates.length > 0 && (
            <label className="md:col-span-4 flex flex-col gap-1.5">
              <span className="text-sm text-muted" data-tip="נושאים, שיעורים ורקע למורה לכל שבוע, עם תאריך לכל שיעור. העתקה שלך: אפשר לשנות הכל">
                להתחיל מפריסה מוכנה
              </span>
              <select className="field" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                <option value="">רצף ריק</option>
                {templates.map((t) => (
                  <option key={t.groupId} value={t.groupId}>
                    {t.name} · {t.lessons} שבועות · {t.teacherName}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="md:col-span-4 flex gap-2">
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "יוצרים…" : "יצירה"}
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => setCreating(false)}>
              ביטול
            </button>
          </div>
        </form>
      )}

      {notice && (
        <p className="mb-4 rounded-2xl bg-blue-soft px-4 py-3 text-sm text-blue-dark" role="status">
          {notice}
        </p>
      )}
      {error && <p className="text-coral mb-4">{error}</p>}

      {groups === null ? (
        <p className="text-muted">טוענים…</p>
      ) : groups.length === 0 ? (
        <div className="bg-white border border-line rounded-3xl p-8 md:p-12 text-center shadow-sm">
          <h2 className="text-2xl font-bold mb-2">מתחילים כאן</h2>
          <p className="text-muted mb-8">שלושה צעדים והרצף מוצג בכיתה.</p>
          <ol className="grid gap-4 md:grid-cols-3 text-start mb-8">
            {[
              { Icon: FolderPlus, title: "יוצרים קבוצה", tip: "קבוצה לכל כיתה או קבוצת לימוד" },
              { Icon: Layers, title: "בונים רצף: נושאים, שיעורים ופריטים", tip: "תולים בכל שיעור קישורים, קבצים ומשימות" },
              { Icon: KeyRound, title: "מצרפים תלמידים עם קוד ומציגים בכיתה", tip: "התלמידים נכנסים עם הקוד של הקבוצה ורואים רק שיעורים שנפתחו" },
            ].map(({ Icon, title, tip }, i) => (
              <li key={title} className="rounded-2xl bg-blue-soft p-5 flex flex-col gap-3" data-tip={tip}>
                <span className="flex items-center gap-3">
                  <span className="grid place-items-center size-9 rounded-full bg-blue text-white text-sm font-bold">{i + 1}</span>
                  <Icon size={22} strokeWidth={2} className="text-blue-dark" />
                </span>
                <span className="font-medium text-blue-dark">{title}</span>
              </li>
            ))}
          </ol>
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            <Plus size={18} strokeWidth={2} /> קבוצה חדשה
          </button>
        </div>
      ) : (
        <div className={`rounded-[2rem] bg-linear-to-b from-blue-soft/70 to-transparent p-3 sm:p-5 ${stats ? "lg:grid lg:grid-cols-[1fr_17rem] lg:gap-6 lg:items-start" : ""}`}>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 content-start" data-tour="folders">
            {sortGroups(groups, stats).map((g, i) => (
              <Folder key={g.id} g={g} s={stats?.byGroup[g.id]} active={i === 0} />
            ))}
          </div>
          {stats && (
            <aside data-tour="stats" className="mt-6 lg:mt-0 bg-white border border-line rounded-3xl p-5 shadow-sm">
              <h2 className="font-bold mb-4">במבט אחד</h2>
              <div className="grid grid-cols-2 gap-y-5 gap-x-3">
                <Ring
                  value={stats.totals.students}
                  max={stats.totals.students}
                  color="var(--blue)"
                  label="תלמידים"
                  tip="סך התלמידים שהצטרפו לכל הקבוצות"
                />
                <Ring
                  value={stats.totals.submissions7}
                  max={stats.totals.submissions}
                  color="var(--orange)"
                  label="הגשות בשבוע"
                  tip="הגשות ב-7 הימים האחרונים, מתוך כל ההגשות"
                />
                <Ring
                  value={stats.totals.openLessons}
                  max={stats.totals.lessons}
                  color="var(--blue-dark)"
                  label={`פתוחים מתוך ${stats.totals.lessons}`}
                  tip="שיעורים שפתוחים לתלמידים, מתוך כל השיעורים"
                />
                <Ring
                  value={stats.totals.helpRequests}
                  max={stats.totals.submissions}
                  color="var(--coral)"
                  label="ביקשו עזרה"
                  tip="בקשות עזרה שממתינות למענה"
                />
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

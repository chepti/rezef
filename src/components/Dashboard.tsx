"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { closestCenter, DndContext, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  EllipsisVertical,
  FolderPlus,
  GraduationCap,
  KeyRound,
  Layers,
  LifeBuoy,
  LockOpen,
  LogIn,
  Plus,
  Settings,
  Trash2,
  Undo2,
  UsersRound,
} from "lucide-react";
import { schoolYearLabel } from "@/lib/school-calendar";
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
  archivedAt?: string | null;
  deletedAt?: string | null;
  sortOrder?: number | null;
  color?: string | null;
};

type GroupState = "active" | "archived" | "trashed";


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

const FOLDER_COLORS = ["#6685f0", "#34b3a0", "#4aa66a", "#c98f0a", "#fb8255", "#fb6965", "#d9649a", "#9b7ede", "#64748b"];

// אחרי גרירה הדפדפן שולח לחיצה על הקישור; מתעלמים ממנה כדי שהרצף לא ייפתח.
let lastDragEnd = 0;
export const markDragEnd = () => {
  lastDragEnd = Date.now();
};

// תיקייה: לשונית בפינת ההתחלה וגוף מעוגל. התיקייה הפעילה ביותר צבועה בכחול המותג, השאר לבנות.
// הלשונית יושבת מעל קו המסגרת של הגוף ומכסה אותו, כדי שלא יהיה קו מפריד בין השניים.
// כל הכרטיס לחיץ (קישור מתוח על הכותרת), והתפריט הוא כפתור אחות ולא בתוך הקישור.
// אפשר לגרור את התיקייה כדי לסדר.
function SortableFolder({
  g,
  s,
  active,
  menuOpen,
  onMenu,
  onState,
  onColor,
}: {
  g: Group;
  s: GroupStat | undefined;
  active: boolean;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onState: (state: GroupState) => void;
  onColor: (color: string | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: g.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1, zIndex: isDragging || menuOpen ? 30 : undefined };
  const filled = active || !!g.color;
  const paint = g.color ? { backgroundColor: g.color, borderColor: g.color } : undefined;
  const tone = filled ? "bg-blue border-blue text-white" : "bg-white border-line text-ink";
  const chip = filled ? "bg-white/20 text-white" : "bg-blue-soft text-blue-dark";
  const fact = filled ? "text-white/90" : "text-muted";
  const item = "flex w-full items-center gap-2 px-4 py-2.5 text-sm text-ink hover:bg-blue-soft text-start";
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div ref={setNodeRef} style={style} className="group relative pt-8 touch-manipulation" data-menu-root {...attributes} role="group" tabIndex={-1} {...listeners}>
      <span
        className={`absolute top-0 start-0 z-10 h-[2.3rem] min-w-24 px-4 rounded-t-2xl border border-b-0 text-xs flex items-center ${tone} ${filled ? "text-white/90" : "text-muted"}`}
        style={paint}
      >
        {schoolYearLabel(g.schoolYear)}
      </span>
      <div className={`relative rounded-3xl rounded-ss-lg border shadow-sm group-hover:shadow-md transition-shadow p-5 flex flex-col gap-3 min-h-44 h-full ${tone}`} style={paint}>
        <h2 className="text-xl font-bold leading-snug pe-10">
          <Link
            href={`/g/${g.id}`}
            draggable={false}
            onClick={(e) => {
              if (Date.now() - lastDragEnd < 500) e.preventDefault();
            }}
            className="after:absolute after:inset-0 after:rounded-3xl"
          >
            {g.name}
          </Link>
        </h2>
        <button
          type="button"
          aria-label="אפשרויות לקבוצה"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          data-tip="ארכיון או פח"
          style={{ position: "absolute" }}
          onPointerDown={stop}
          onMouseDown={stop}
          onTouchStart={stop}
          onClick={() => onMenu(!menuOpen)}
          className={`absolute top-3 end-3 z-20 grid place-items-center size-9 rounded-full transition-colors ${
            filled ? "text-white hover:bg-white/25" : "text-muted hover:bg-blue-soft hover:text-ink"
          } ${menuOpen ? (filled ? "bg-white/25" : "bg-blue-soft") : ""}`}
        >
          <EllipsisVertical size={20} strokeWidth={2} />
        </button>
        {menuOpen && (
          <div role="menu" onPointerDown={stop} onMouseDown={stop} onTouchStart={stop} className="absolute top-12 end-3 z-30 w-56 overflow-hidden rounded-2xl border border-line bg-white shadow-lg">
            <button role="menuitem" className={item} onClick={() => onState("archived")}>
              <Archive size={16} strokeWidth={2} /> העברה לארכיון
            </button>
            <button role="menuitem" className={`${item} text-coral`} onClick={() => onState("trashed")}>
              <Trash2 size={16} strokeWidth={2} /> העברה לפח
            </button>
            <div className="border-t border-line px-4 py-3">
              <p className="text-xs text-muted mb-2">צבע התיקייה</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-label="צבע ברירת מחדל" data-tip="ברירת מחדל" onClick={() => onColor(null)} className={`size-6 rounded-full border border-line bg-white ${!g.color ? "ring-2 ring-offset-2 ring-ink/40" : ""}`} />
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`צבע ${c}`}
                    onClick={() => onColor(c)}
                    style={{ backgroundColor: c }}
                    className={`size-6 rounded-full ${g.color === c ? "ring-2 ring-offset-2 ring-ink/40" : ""}`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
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
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${filled ? "bg-white text-coral" : "bg-coral/10 text-coral"}`}
                data-tip="תלמידים שביקשו עזרה ועוד לא קיבלו מענה"
              >
                <LifeBuoy size={14} strokeWidth={2} /> {s.helpRequests} ביקשו עזרה
              </span>
            )}
          </div>
        )}
        <span className={`mt-auto inline-flex items-center gap-1.5 text-sm font-medium ${filled ? "text-white" : "text-blue-dark"}`}>
          לרצף <ArrowLeft size={16} strokeWidth={2} className="transition-transform group-hover:-translate-x-1" />
        </span>
      </div>
    </div>
  );
}

// שורה קטנה בארכיון או בפח: שם, פרטים, ופעולת שחזור.
function ParkedRow({ g, onState, trashed }: { g: Group; onState: (state: GroupState) => void; trashed: boolean }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{g.name}</p>
        <p className="text-xs text-muted">
          {schoolYearLabel(g.schoolYear)}
          {g.className ? ` · כיתה ${g.className}` : ""}
          {g.subjectName ? ` · ${g.subjectName}` : ""}
        </p>
      </div>
      {!trashed && (
        <Link href={`/g/${g.id}`} className="btn btn-ghost !py-1.5 text-sm">
          פתיחה
        </Link>
      )}
      <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => onState("active")} data-tip="החזרה למסך הקבוצות">
        {trashed ? <Undo2 size={15} strokeWidth={2} /> : <ArchiveRestore size={15} strokeWidth={2} />} שחזור
      </button>
      {!trashed && (
        <button className="btn-icon !p-2 text-coral" onClick={() => onState("trashed")} aria-label="העברה לפח" data-tip="העברה לפח">
          <Trash2 size={16} strokeWidth={2} />
        </button>
      )}
    </li>
  );
}

// סדר ידני אם נקבע (מי שעוד לא סודרה בסוף); בלי סדר ידני, הפעילה ביותר ראשונה.
function sortGroups(groups: Group[], stats: Stats | null): Group[] {
  const at = (g: Group) => stats?.byGroup[g.id]?.lastActivity ?? g.createdAt ?? "";
  return [...groups].sort((a, b) => {
    const oa = a.sortOrder ?? Infinity;
    const ob = b.sortOrder ?? Infinity;
    if (oa !== ob) return oa < ob ? -1 : 1;
    return at(b) > at(a) ? 1 : at(b) < at(a) ? -1 : 0;
  });
}

// הצבועה בכחול: הקבוצה עם הפעילות האחרונה, בלי קשר למקום שלה בסדר.
function mostActiveId(groups: Group[], stats: Stats | null): number | null {
  const at = (g: Group) => stats?.byGroup[g.id]?.lastActivity ?? g.createdAt ?? "";
  let best: Group | null = null;
  for (const g of groups) if (!best || at(g) > at(best)) best = g;
  return best?.id ?? null;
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
  const [busy, setBusy] = useState(false);
  const [trashed, setTrashed] = useState<Group[]>([]);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [showParked, setShowParked] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  useEffect(() => {
    // סגירת התפריט בלחיצה מחוץ לו.
    if (menuId === null) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-menu-root]")) setMenuId(null);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuId]);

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
      // תלמיד מחובר שפתח את כתובת הרצף: מעבירים אותו לקבוצות שלו, לא למסך כניסה של מורים.
      const stu = await fetch("/api/student/me")
        .then((r) => (r.ok ? (r.json() as Promise<{ signedIn: boolean }>) : null))
        .catch(() => null);
      if (stu?.signedIn) {
        window.location.replace("/s");
        return;
      }
      setLoggedOut(true);
      setGroups([]);
      return;
    }
    if (!res.ok) {
      setError("לא הצלחנו לטעון את הקבוצות");
      setGroups([]);
      return;
    }
    const data = (await res.json()) as { groups: Group[]; trashed?: Group[] };
    setGroups(data.groups);
    setTrashed(data.trashed ?? []);
    setStats(await statsReq);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function create(e: React.FormEvent, thenPlan = false) {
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
    if (thenPlan) {
      const { group } = (await res.json()) as { group: Group };
      window.location.href = `/plans?group=${group.id}`;
      return;
    }
    setBusy(false);
    setName("");
    setClassName("");
    setSubjectName("");
    setTags([]);
    setCreating(false);
    await load();
  }

  function say(text: string) {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 6000);
  }

  async function setState(g: Group, state: GroupState) {
    setMenuId(null);
    const res = await fetch(`/api/groups/${g.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ state }),
    });
    if (!res.ok) {
      setError("הפעולה לא הצליחה");
      return;
    }
    if (state === "archived") say(`"${g.name}" הועברה לארכיון. אפשר לשחזר ממנו בתחתית הדף.`);
    if (state === "trashed") say(`"${g.name}" הועברה לפח. אפשר לשחזר ממנו בתחתית הדף.`);
    await load();
  }

  async function setColor(g: Group, color: string | null) {
    setGroups((prev) => (prev ? prev.map((x) => (x.id === g.id ? { ...x, color } : x)) : prev));
    const res = await fetch(`/api/groups/${g.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ color }),
    });
    if (!res.ok) {
      setError("לא הצלחנו לשמור את הצבע");
      await load();
    }
  }

  async function saveOrder(ordered: Group[]) {
    // מעדכנים מיד במסך, ושומרים ברקע.
    setGroups((prev) => (prev ? prev.map((g) => ({ ...g, sortOrder: ordered.findIndex((o) => o.id === g.id) + 1 || g.sortOrder })) : prev));
    const res = await fetch("/api/groups/order", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: ordered.map((g) => g.id) }),
    });
    if (!res.ok) {
      setError("לא הצלחנו לשמור את הסדר");
      await load();
    }
  }

  function onDragEnd(e: DragEndEvent, list: Group[]) {
    const { active, over } = e;
    markDragEnd();
    if (!over || active.id === over.id) return;
    const from = list.findIndex((g) => g.id === active.id);
    const to = list.findIndex((g) => g.id === over.id);
    if (from < 0 || to < 0) return;
    void saveOrder(arrayMove(list, from, to));
  }

  if (loggedOut) {
    const failed = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("login_error");
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <h1 className="text-3xl font-extrabold mb-3">הרצף של חומר פתוח</h1>
        <p className="text-muted mb-8">מי נכנס?</p>
        <div className="flex flex-col gap-3">
          <a href="/s" className="btn btn-primary justify-center !py-3 text-lg">
            <GraduationCap size={20} strokeWidth={2} /> אני תלמיד/ה
          </a>
          <a href="/api/auth/start" className="btn btn-ghost justify-center !py-3 text-lg">
            <LogIn size={20} strokeWidth={2} /> אני מורה: כניסה עם חומר פתוח
          </a>
        </div>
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
          <div className="md:col-span-4 flex gap-2">
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "יוצרים…" : "יצירה"}
            </button>
            <button className="btn btn-ghost" type="button" disabled={busy} onClick={(e) => create(e, true)} data-tip="הנושאים, השיעורים והחומר היבש לכל שיעור, לפי תחום הדעת והשכבה. אפשר לשנות הכל לפני ההפעלה">
              יצירה ובחירת פריסה שנתית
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
      {toast && (
        <p className="mb-4 rounded-2xl bg-blue-soft px-4 py-3 text-sm text-blue-dark" role="status">
          {toast}
        </p>
      )}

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
          {(() => {
            const live = sortGroups(groups.filter((g) => !g.archivedAt), stats);
            const activeId = mostActiveId(live, stats);
            return (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => setMenuId(null)} onDragCancel={markDragEnd} onDragEnd={(e) => onDragEnd(e, live)}>
                <SortableContext items={live.map((g) => g.id)} strategy={rectSortingStrategy}>
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 content-start" data-tour="folders">
                    {live.map((g) => (
                      <SortableFolder
                        key={g.id}
                        g={g}
                        s={stats?.byGroup[g.id]}
                        active={g.id === activeId}
                        menuOpen={menuId === g.id}
                        onMenu={(open) => setMenuId(open ? g.id : null)}
                        onState={(st) => setState(g, st)}
                        onColor={(c) => setColor(g, c)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            );
          })()}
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

      {groups && (groups.some((g) => g.archivedAt) || trashed.length > 0) && (
        <section className="mt-10">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
            aria-expanded={showParked}
            onClick={() => setShowParked((v) => !v)}
          >
            ארכיון ({groups.filter((g) => g.archivedAt).length}) · פח ({trashed.length})
            <ChevronDown size={16} strokeWidth={2} className={`transition-transform ${showParked ? "rotate-180" : ""}`} />
          </button>
          {showParked && (
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              {(
                [
                  { title: "ארכיון", list: groups.filter((g) => g.archivedAt), isTrash: false, empty: "אין קבוצות בארכיון" },
                  { title: "פח", list: trashed, isTrash: true, empty: "הפח ריק" },
                ] as const
              ).map(({ title, list, isTrash, empty }) => (
                <div key={title}>
                  <h2 className="font-bold mb-2">{title}</h2>
                  {list.length === 0 ? (
                    <p className="text-sm text-muted">{empty}</p>
                  ) : (
                    <ul className="grid gap-2">
                      {list.map((g) => (
                        <ParkedRow key={g.id} g={g} trashed={isTrash} onState={(st) => setState(g, st)} />
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

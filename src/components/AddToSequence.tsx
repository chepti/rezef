"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, FolderPlus, Monitor, Plus, Sparkles, UsersRound } from "lucide-react";

type Group = { id: number; name: string; className: string | null; subjectName: string | null; archivedAt?: string | null; color?: string | null };
type Item = { url: string; title: string; image: string | null };

// מגיע מחומר פתוח (כפתור "להוסיף לרצף") בלשונית חדשה: ?url=&title=&img=
function readItem(): Item | null {
  const p = new URLSearchParams(window.location.search);
  const url = p.get("url") ?? "";
  if (!/^https?:\/\//i.test(url) || url.length > 1500) return null;
  const img = p.get("img") ?? "";
  let image: string | null = null;
  try {
    const u = new URL(img);
    // תמונה רק מהאתר של חומר פתוח, כדי שקישור זר לא יטען משאב מכתובת אחרת.
    if (u.protocol === "https:" && (u.hostname === "openstuff.co.il" || u.hostname.endsWith(".openstuff.co.il"))) image = u.href;
  } catch {}
  return { url, title: (p.get("title") ?? "").slice(0, 200) || url, image };
}

function boardHref(groupId: number, item: Item) {
  const q = new URLSearchParams({ add: item.url, t: item.title });
  if (item.image) q.set("i", item.image);
  return `/g/${groupId}?${q.toString()}`;
}

export default function AddToSequence() {
  const [item, setItem] = useState<Item | null | undefined>(undefined);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const it = readItem();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItem(it);
    if (!it) return;
    fetch("/api/groups")
      .then(async (res) => {
        if (res.status === 401) {
          // לא מחוברת: כניסה דרך חומר פתוח וחזרה לכאן עם אותו פריט.
          window.location.replace(`/api/auth/start?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          return;
        }
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { groups: Group[] };
        setGroups(data.groups.filter((g) => !g.archivedAt));
      })
      .catch(() => setError("לא הצלחנו לטעון את הקבוצות. אפשר לרענן את העמוד ולנסות שוב."));
  }, []);

  async function createGroup() {
    if (!item || !name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/groups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name.trim() }) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.group) throw new Error(data?.error ?? "פתיחת הקבוצה נכשלה");
      window.location.href = boardHref(data.group.id, item);
    } catch (e) {
      setError(e instanceof Error ? e.message : "פתיחת הקבוצה נכשלה");
      setBusy(false);
    }
  }

  if (item === undefined) return <div className="p-10 text-center text-muted">טוענים…</div>;
  if (item === null) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <h1 className="text-2xl font-extrabold mb-3">אין כאן פריט להוספה</h1>
        <p className="text-muted mb-6">אפשר להגיע לכאן מהכפתור «להוסיף לרצף» בעמוד של כל פריט בחומר פתוח.</p>
        <Link href="/" className="btn btn-primary">לרצף שלי</Link>
      </div>
    );
  }

  const chip = (
    <div className="mx-auto mb-8 flex max-w-md items-center gap-3 rounded-2xl border bg-white p-3 text-start shadow-sm">
      {item.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-soft text-blue-dark">
          <BookOpen size={22} strokeWidth={2} />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-xs text-muted">הפריט שמוסיפים</p>
        <p className="font-bold line-clamp-2">{item.title}</p>
      </div>
    </div>
  );

  if (groups === null) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-14 text-center">
        {chip}
        {error ? <p className="text-coral">{error}</p> : <p className="text-muted">בודקים את הרצף שלך…</p>}
      </div>
    );
  }

  // אין עדיין קבוצות: הסבר קצר על המערכת והזמנה לפתוח קבוצה.
  if (groups.length === 0 || creating) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-12">
        <div className="text-center">
          {chip}
          <h1 className="text-3xl font-extrabold mb-3">{groups.length === 0 ? "הרצף של חומר פתוח" : "קבוצה חדשה"}</h1>
          {groups.length === 0 && (
            <p className="text-muted mb-8">מקום אחד לארגן את התכנים הלימודיים של הכיתה: מה לומדים, באיזה נושא ובאיזה שבוע.</p>
          )}
        </div>
        {groups.length === 0 && (
          <div className="mb-8 grid gap-3 sm:grid-cols-3">
            {[
              { icon: BookOpen, title: "ארגון התכנים", text: "פריטים, קישורים ופעילויות מסודרים לפי נושאים ושבועות, כמו תכנון שנתי חי." },
              { icon: Monitor, title: "הקרנה בכיתה", text: "אפשר להציג כל פריט במסך מלא, שיעור אחרי שיעור, בלי לחפש קישורים באמצע." },
              { icon: UsersRound, title: "שיוך לתלמידים", text: "התלמידים נכנסים עם קוד הקבוצה ורואים רק את מה שנפתח להם." },
            ].map((f) => (
              <div key={f.title} className="rounded-2xl border bg-white p-4 text-start shadow-sm">
                <f.icon size={22} strokeWidth={2} className="mb-2 text-blue-dark" />
                <p className="font-bold mb-1">{f.title}</p>
                <p className="text-sm text-muted">{f.text}</p>
              </div>
            ))}
          </div>
        )}
        <form
          className="mx-auto flex max-w-md flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            createGroup();
          }}
        >
          <label className="text-sm font-medium" htmlFor="gname">
            שם הקבוצה (למשל «ז׳ 2 מדעים»)
          </label>
          <input
            id="gname"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            className="rounded-full border bg-white px-5 py-3 outline-none focus:border-blue"
          />
          <button type="submit" className="btn btn-primary justify-center !py-3" disabled={!name.trim() || busy}>
            <FolderPlus size={18} strokeWidth={2} /> {busy ? "פותחים…" : "פתיחת קבוצה והוספת הפריט"}
          </button>
          {creating && (
            <button type="button" className="btn btn-ghost justify-center" onClick={() => setCreating(false)}>
              חזרה לבחירת קבוצה
            </button>
          )}
          {error && <p className="text-coral text-center">{error}</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-5 py-12 text-center">
      {chip}
      <h1 className="text-3xl font-extrabold mb-2">לאיזו קבוצה מוסיפים?</h1>
      <p className="text-muted mb-7">אחרי הבחירה הקבוצה נפתחת, והפריט צמוד לעכבר: לוחצים על השיעור הרצוי כדי להניח אותו שם.</p>
      <div className="flex flex-col gap-3">
        {groups.map((g) => (
          <a
            key={g.id}
            href={boardHref(g.id, item)}
            className="group flex items-center gap-3 rounded-2xl border bg-white p-4 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-blue hover:shadow-md"
          >
            <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: g.color ?? "var(--blue)" }} />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold">{g.name}</span>
              {(g.className || g.subjectName) && <span className="block text-sm text-muted">{[g.className, g.subjectName].filter(Boolean).join(" · ")}</span>}
            </span>
            <Sparkles size={18} strokeWidth={2} className="shrink-0 text-blue-dark opacity-0 transition group-hover:opacity-100" />
          </a>
        ))}
        <button type="button" className="btn btn-ghost justify-center !py-3" onClick={() => setCreating(true)}>
          <Plus size={18} strokeWidth={2} /> קבוצה חדשה
        </button>
      </div>
    </div>
  );
}

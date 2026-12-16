"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, GraduationCap, KeyRound, LogIn, LogOut, ShieldCheck, Users } from "lucide-react";
import DoodleField from "./DoodleField";
import FunBubble from "./FunBubble";

// רקע קשקושים שמגיב לעכבר מאחורי תוכן הדף.
function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[calc(100vh-7rem)] overflow-hidden">
      <DoodleField />
      {children}
      <FunBubble />
    </div>
  );
}

type Me = {
  signedIn: boolean;
  googleReady: boolean;
  devLogin: boolean;
  groups: Array<{ id: number; name: string; subjectName: string | null; nickname: string; teacher: string }>;
};

const ERRORS: Record<string, string> = {
  domain: "אפשר להיכנס רק עם חשבון Google של בית הספר. חשבון פרטי לא מתאים.",
  "not-ready": "הכניסה לתלמידים עדיין לא הופעלה. נסו שוב בקרוב.",
  login: "הכניסה לא הושלמה. נסו שוב.",
  off: "הכניסה לתלמידים סגורה כרגע.",
};

export default function StudentHome({ error }: { error: string }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loadError, setLoadError] = useState("");
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [notice, setNotice] = useState("");
  // קוד שהגיע בקישור מהמורה (/s?code=...). נשמר גם לאורך הכניסה עם Google, שמחזירה לדף בלי הפרמטר.
  const [linkCode, setLinkCode] = useState("");
  const [groupName, setGroupName] = useState("");

  const load = useCallback(() => {
    fetch("/api/student/me")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Me) => setMe(d))
      .catch(() => setLoadError("לא הצלחנו לטעון. נסו לרענן את הדף."));
  }, []);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("code")?.replace(/\s+/g, "").toUpperCase() ?? "";
    const saved = fromUrl || sessionStorage.getItem("rezef.joinCode") || "";
    if (saved) {
      sessionStorage.setItem("rezef.joinCode", saved);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLinkCode(saved);
      setCode(saved);
    }
    load();
    // הודעה מהמנהלת (למשל תחזוקה), אם יש.
    fetch("/api/public-settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { studentNotice?: string } | null) => d?.studentNotice && setNotice(d.studentNotice))
      .catch(() => {});
  }, [load]);

  // מחוברים וקיבלנו קוד בקישור: אם כבר חברים בקבוצה נכנסים אליה ישר, ואחרת מציגים את שמה בטופס.
  useEffect(() => {
    if (!me?.signedIn || !linkCode) return;
    fetch(`/api/student/join?code=${encodeURIComponent(linkCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { groupId: number; name: string; member: boolean } | null) => {
        if (!d) return;
        if (d.member) {
          sessionStorage.removeItem("rezef.joinCode");
          window.location.replace(`/s/g/${d.groupId}`);
        } else setGroupName(d.name);
      })
      .catch(() => {});
  }, [me?.signedIn, linkCode]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setJoinError("");
    try {
      const res = await fetch("/api/student/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, nickname }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "ההצטרפות נכשלה");
      sessionStorage.removeItem("rezef.joinCode");
      window.location.href = `/s/g/${data.groupId}`;
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "ההצטרפות נכשלה");
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/student/auth/logout", { method: "POST" }).catch(() => {});
    load();
  }

  if (loadError) return <p className="p-10 text-coral">{loadError}</p>;
  if (!me)
    return (
      <Stage>
        <p className="relative p-10 text-muted">טוענים…</p>
      </Stage>
    );

  if (!me.signedIn)
    return (
      <Stage>
        <main className="relative mx-auto flex max-w-md flex-col gap-5 px-5 py-12 text-center">
          <div className="flex flex-col items-center gap-4 rounded-[2rem] border border-line bg-white/95 p-7 shadow-lg backdrop-blur-sm">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-blue to-blue-dark text-white shadow-md">
              <GraduationCap size={32} strokeWidth={2} />
            </span>
            <h1 className="text-3xl font-extrabold">כניסת תלמידים</h1>
            {notice && (
              <p className="rounded-2xl bg-blue-soft px-4 py-3 text-sm text-blue-dark" role="status">
                {notice}
              </p>
            )}
            <p className="text-muted">
              {linkCode ? "נכנסים עם חשבון Google של בית הספר, והקוד של הקבוצה כבר מוכן." : "נכנסים עם חשבון Google של בית הספר, ומצטרפים לקבוצה עם הקוד שקיבלתם מהמורה."}
            </p>
            {linkCode && (
              <p className="inline-flex items-center gap-2 rounded-full bg-orange/15 px-4 py-1.5 text-sm font-bold text-orange">
                <KeyRound size={16} strokeWidth={2} /> קוד הקבוצה מוכן
              </p>
            )}
            {error && ERRORS[error] && (
              <p className="rounded-2xl bg-coral/10 px-4 py-3 text-sm text-coral" role="alert">
                {ERRORS[error]}
              </p>
            )}
            <a className="btn btn-primary w-full justify-center !py-3.5 text-lg shadow-md" href="/api/student/auth/start">
              <LogIn size={20} strokeWidth={2} /> כניסה עם Google של בית הספר
            </a>
            {!me.googleReady && <p className="text-xs text-muted">הכניסה לתלמידים עדיין לא הופעלה במערכת.</p>}
            {me.devLogin && (
              <a className="btn btn-ghost justify-center" href="/api/student/auth/dev">
                כניסת תלמיד לדוגמה (פיתוח מקומי)
              </a>
            )}
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
              <ShieldCheck size={14} strokeWidth={2} className="shrink-0 text-green-700" />
              אנחנו לא שומרים את השם או את כתובת המייל שלכם. בקבוצה תופיעו בכינוי שתבחרו.
            </p>
          </div>
        </main>
      </Stage>
    );

  return (
    <Stage>
    <main className="relative mx-auto flex max-w-2xl flex-col gap-6 px-5 py-10">
      {notice && (
        <p className="rounded-2xl bg-blue-soft px-4 py-3 text-sm text-blue-dark" role="status">
          {notice}
        </p>
      )}
      <div className="flex items-center gap-3">
        <h1 className="text-3xl font-extrabold">הקבוצות שלי</h1>
        <button className="btn btn-ghost ms-auto" onClick={logout}>
          <LogOut size={16} strokeWidth={2} /> יציאה
        </button>
      </div>

      {me.groups.length > 0 ? (
        <ul className="flex flex-col gap-2.5">
          {me.groups.map((g, i) => (
            <li key={g.id} className="rz-rise" style={{ "--i": i } as React.CSSProperties}>
              <a
                href={`/s/g/${g.id}`}
                className="flex items-center gap-3 rounded-3xl border border-line bg-white/95 p-4 transition hover:border-blue hover:shadow-sm"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-soft text-blue-dark">
                  <Users size={20} strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-bold">{g.name}</span>
                  <span className="block truncate text-sm text-muted">
                    {[g.subjectName, g.teacher, `הכינוי שלי: ${g.nickname}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <ArrowLeft size={18} strokeWidth={2} className="shrink-0 text-muted" />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-line bg-white/60 p-6 text-center text-muted">
          עדיין לא הצטרפתם לקבוצה. הזינו את הקוד שקיבלתם מהמורה.
        </p>
      )}

      <form onSubmit={join} className="flex flex-col gap-3 rounded-3xl border border-line bg-white p-5">
        <h2 className="text-lg font-bold">{groupName ? `הצטרפות לקבוצה: ${groupName}` : "הצטרפות לקבוצה"}</h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="text-muted">קוד הקבוצה</span>
            <input
              className="field font-mono tracking-widest uppercase"
              dir="ltr"
              autoFocus={!linkCode}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              maxLength={12}
              required
              autoComplete="off"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="text-muted" data-tip="כינוי, ולא השם המלא. המורה רואה אותו ויכולה לשנות אותו">
              כינוי
            </span>
            <input className="field" value={nickname} onChange={(e) => setNickname(e.target.value)} minLength={2} maxLength={24} required autoComplete="off" autoFocus={Boolean(linkCode)} />
          </label>
        </div>
        {joinError && (
          <p className="text-sm text-coral" role="alert">
            {joinError}
          </p>
        )}
        <button className="btn btn-primary self-start" disabled={busy}>
          {busy ? "מצטרפים…" : "הצטרפות"}
        </button>
      </form>
    </main>
    </Stage>
  );
}

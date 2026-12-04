import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { getDb, tables } from "@/db";
import { readSessionToken, SESSION_COOKIE } from "./auth";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Teacher = typeof tables.teachers.$inferSelect;

// מורים שזוהו לפי מפתח סוכן (ולא לפי כניסה בדפדפן). לסוכן אין גישה לניהול ולניהול מפתחות.
const agentAuthed = new WeakSet<object>();
export const isAgentAuthed = (t: Teacher) => agentAuthed.has(t);

// מפתח סוכן: בכותרת X-Key, או Authorization: Bearer rzf_...
export function keyFromHeaders(h: Headers): string | null {
  const direct = h.get("x-key");
  if (direct) return direct.trim();
  const auth = h.get("authorization");
  const m = auth?.match(/^Bearer\s+(rzf_\S+)$/i);
  return m ? m[1] : null;
}

export async function requireTeacher(): Promise<Teacher> {
  // cookies() קודם לכל גישה ל-DB: כך בזמן build הבקשה נעצרת מיד כדינמית ולא מתחילה אתחול DB.
  const jar = await cookies();
  const key = keyFromHeaders(await headers());
  // מפתח סוכן פותח רק את /api/agent (תכנים וצירים). כל שאר ה-API, כולל תוצאות ותלמידים, סגור לו.
  if (key) throw new HttpError(403, "מפתח סוכן עובד רק מול /api/agent");
  const db = await getDb();

  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const teacherId = await readSessionToken(token);
    if (teacherId) {
      const [teacher] = await db.select().from(tables.teachers).where(eq(tables.teachers.id, teacherId)).limit(1);
      if (teacher?.blocked) throw new HttpError(403, "הגישה לחשבון הזה הושעתה. אפשר לפנות למנהלת המערכת");
      if (teacher) return teacher;
    }
  }

  // מצב פיתוח מקומי בלבד: מורה קבוע בלי כניסה. בייצור DEV_LOGIN לא מוגדר.
  if (process.env.DEV_LOGIN === "1") {
    const existing = await db.select().from(tables.teachers).where(eq(tables.teachers.wpUserId, -1)).limit(1);
    if (existing[0]) return existing[0];
    const [created] = await db
      .insert(tables.teachers)
      .values({ displayName: "מורה לדוגמה", wpUserId: -1 })
      .returning();
    return created;
  }

  throw new HttpError(401, "נדרשת התחברות");
}

// אזור הניהול: רק מורה שסומנה כמנהלת בכניסה האחרונה.
export async function requireAdmin(): Promise<Teacher> {
  const teacher = await requireTeacher();
  if (isAgentAuthed(teacher)) throw new HttpError(403, "מפתח סוכן לא פותח את אזור הניהול");
  if (!teacher.isAdmin && process.env.DEV_LOGIN !== "1") throw new HttpError(403, "אין הרשאת ניהול");
  return teacher;
}

// עורכת פריסות: יכולה לסמן רצף שלה כפריסה בספרייה. מנהלת היא גם עורכת.
export const canEditPlans = (t: Teacher) => t.isEditor || t.isAdmin || process.env.DEV_LOGIN === "1";

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) {
    return Response.json({ error: e.message }, { status: e.status });
  }
  console.error(e);
  return Response.json({ error: "שגיאת שרת" }, { status: 500 });
}

import { timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, tables } from "@/db";
import { writePlan } from "@/lib/plans";
import { HttpError } from "@/lib/session";

// ייבוא פריסה שנתית מוכנה (נושאים ושיעורים) לקטלוג כטיוטה, לאישור העורכות. נקרא ידנית עם מפתח פנימי.
function keyMatches(given: string | null): boolean {
  const expected = process.env.INTERNAL_KEY;
  if (!expected || expected.length < 32 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const lesson = z.object({
  title: z.string().min(1).max(200),
  goals: z.string().max(4000).optional(),
  background: z.string().max(12000).optional(),
  kind: z.enum(["core", "extension"]).optional(),
  hours: z.string().max(20).optional(),
});

const schema = z.object({
  ownerWpUserId: z.number().int().positive(),
  title: z.string().min(1).max(120),
  description: z.string().max(600).optional(),
  subject: z.string().max(60),
  grade: z.string().max(30),
  sector: z.string().max(40).optional(),
  textbook: z.string().max(120).optional(),
  sourceUrl: z.string().max(300).optional(),
  replaceDraft: z.boolean().optional(),
  topics: z.array(z.object({ name: z.string().min(1).max(80), subtitle: z.string().max(300).optional(), lessons: z.array(lesson).min(1) })).min(1).max(20),
});

export async function POST(req: NextRequest) {
  if (!keyMatches(req.headers.get("x-internal-key"))) return Response.json({ error: "אין הרשאה" }, { status: 401 });
  try {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "בקשה לא תקינה");
    const b = parsed.data;
    const db = await getDb();
    const [owner] = await db.select({ id: tables.teachers.id }).from(tables.teachers).where(eq(tables.teachers.wpUserId, b.ownerWpUserId)).limit(1);
    if (!owner) throw new HttpError(404, "המורה לא נמצאה ברצף");
    const [dup] = await db.select({ id: tables.plans.id, status: tables.plans.status }).from(tables.plans).where(and(eq(tables.plans.scope, "catalog"), eq(tables.plans.title, b.title))).limit(1);
    if (dup) {
      // החלפה מותרת רק בטיוטה, לעולם לא בפריסה שפורסמה.
      if (!b.replaceDraft || dup.status !== "draft") throw new HttpError(409, `פריסה בשם הזה כבר קיימת (${dup.id})`);
      await db.delete(tables.plans).where(eq(tables.plans.id, dup.id));
    }
    const id = await writePlan({ scope: "catalog", ownerTeacherId: owner.id, status: "draft" }, b);
    const lessons = b.topics.reduce((n, t) => n + t.lessons.length, 0);
    return Response.json({ planId: id, topics: b.topics.length, lessons });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "הייבוא נכשל" }, { status: 500 });
  }
}

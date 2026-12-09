import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, tables } from "@/db";
import { importPlan, parsePlanJs } from "@/lib/plan-import";
import { HttpError } from "@/lib/session";

// ייבוא פריסה שנתית מ-chepti.com/science לספרייה. מופעל ידנית עם מפתח פנימי.
function keyMatches(given: string | null): boolean {
  const expected = process.env.INTERNAL_KEY;
  if (!expected || expected.length < 32 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const schema = z
  .object({
    url: z.string().url(),
    ownerWpUserId: z.number().int().positive().optional(),
    ownerTeacherId: z.number().int().positive().optional(),
    name: z.string().max(120).optional(),
    className: z.string().max(20).optional(),
    grade: z.string().max(30).optional(),
    sector: z.string().max(40).optional(),
    textbook: z.string().max(120).optional(),
  })
  .refine((b) => b.ownerWpUserId || b.ownerTeacherId, "חסר בעלים");

export async function POST(req: NextRequest) {
  if (!keyMatches(req.headers.get("x-internal-key"))) {
    return Response.json({ error: "אין הרשאה" }, { status: 401 });
  }
  try {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "בקשה לא תקינה");
    const body = parsed.data;
    const url = new URL(body.url);
    if (url.protocol !== "https:" || url.hostname !== "chepti.com") throw new HttpError(400, "ייבוא רק מ-chepti.com");

    const db = await getDb();
    const [owner] = await db
      .select({ id: tables.teachers.id })
      .from(tables.teachers)
      .where(body.ownerTeacherId ? eq(tables.teachers.id, body.ownerTeacherId) : eq(tables.teachers.wpUserId, body.ownerWpUserId!))
      .limit(1);
    if (!owner) throw new HttpError(404, "המורה לא נמצאה ברצף (צריך להתחבר פעם אחת)");

    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new HttpError(502, `הורדת הפריסה נכשלה (${res.status})`);
    const data = parsePlanJs(await res.text());
    return Response.json(await importPlan(data, owner.id, { name: body.name, className: body.className, grade: body.grade, sector: body.sector, textbook: body.textbook, sourceUrl: body.url }));
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "הייבוא נכשל" }, { status: 500 });
  }
}

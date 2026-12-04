import { timingSafeEqual } from "node:crypto";
import { type NextRequest } from "next/server";
import { runWeeklyDigest } from "@/lib/digest";

// מייל מוצאי השבת. נקרא מ-cron בשרת עם מפתח פנימי.
// ?dry=1 מחזיר את התוכן בלי לשלוח; ?teacher=<id> למורה אחת; ?today=YYYY-MM-DD לבדיקה של שבוע אחר.
function keyMatches(given: string | null): boolean {
  const expected = process.env.INTERNAL_KEY;
  if (!expected || expected.length < 32 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!keyMatches(req.headers.get("x-internal-key"))) {
    return Response.json({ error: "אין הרשאה" }, { status: 401 });
  }
  const sp = req.nextUrl.searchParams;
  const teacher = Number(sp.get("teacher")) || undefined;
  const today = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("today") ?? "") ? sp.get("today")! : undefined;
  try {
    return Response.json(await runWeeklyDigest({ dry: sp.get("dry") === "1", teacherId: teacher, today }));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "המייל נכשל" }, { status: 502 });
  }
}

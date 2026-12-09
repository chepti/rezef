import { timingSafeEqual } from "node:crypto";
import { type NextRequest } from "next/server";
import { migrateOldTemplates } from "@/lib/plans";

// חד-פעמי: מעביר רצפים שסומנו "פריסה בספרייה" לקטלוג הפריסות החדש. בטוח להרצה חוזרת.
export async function POST(req: NextRequest) {
  const expected = process.env.INTERNAL_KEY;
  const given = req.headers.get("x-internal-key");
  const ok = !!expected && expected.length >= 32 && !!given && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return Response.json({ error: "אין הרשאה" }, { status: 401 });
  return Response.json({ migrated: await migrateOldTemplates() });
}

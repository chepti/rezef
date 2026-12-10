import { timingSafeEqual } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, tables } from "@/db";

// קיצור שמות נושאים בפריסות טיוטה בקטלוג: שם קצר בנושא, והשם המלא עובר לכותרת משנה. מפתח פנימי בלבד.
function keyMatches(given: string | null): boolean {
  const expected = process.env.INTERNAL_KEY;
  if (!expected || expected.length < 32 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const schema = z.object({
  plans: z
    .array(
      z.object({
        title: z.string().min(1),
        topics: z.array(z.object({ position: z.number().int().positive(), name: z.string().min(1).max(80), subtitle: z.string().max(300) })),
      }),
    )
    .min(1)
    .max(200),
});

export async function POST(req: NextRequest) {
  if (!keyMatches(req.headers.get("x-internal-key"))) return Response.json({ error: "אין הרשאה" }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "בקשה לא תקינה" }, { status: 400 });
  const db = await getDb();
  const { plans, planTopics } = tables;
  const report: Array<{ title: string; updated: number; note?: string }> = [];
  for (const p of parsed.data.plans) {
    const [plan] = await db
      .select({ id: plans.id, status: plans.status })
      .from(plans)
      .where(and(eq(plans.scope, "catalog"), eq(plans.title, p.title)))
      .limit(1);
    if (!plan) {
      report.push({ title: p.title, updated: 0, note: "לא נמצאה" });
      continue;
    }
    // רק טיוטות: פריסה שפורסמה או נערכה על ידי עורכת לא נוגעים בה.
    if (plan.status !== "draft") {
      report.push({ title: p.title, updated: 0, note: "לא טיוטה" });
      continue;
    }
    const ts = await db.select().from(planTopics).where(eq(planTopics.planId, plan.id)).orderBy(asc(planTopics.position));
    let n = 0;
    for (const t of p.topics) {
      const row = ts.find((x) => x.position === t.position);
      if (!row) continue;
      await db.update(planTopics).set({ name: t.name.trim(), subtitle: t.subtitle.trim() }).where(eq(planTopics.id, row.id));
      n++;
    }
    report.push({ title: p.title, updated: n, note: ts.length === p.topics.length ? undefined : `בפריסה ${ts.length} נושאים, התקבלו ${p.topics.length}` });
  }
  return Response.json({ report });
}

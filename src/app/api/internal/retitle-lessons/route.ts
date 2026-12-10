import { timingSafeEqual } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, tables } from "@/db";

// קיצור שמות שיעורים בפריסות טיוטה בקטלוג. השם המלא הקודם נשמר בראש החומר היבש. מפתח פנימי בלבד.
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
        lessons: z.array(z.object({ t: z.number().int().positive(), l: z.number().int().positive(), name: z.string().min(1).max(60) })),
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
  const { plans, planTopics, planLessons } = tables;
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
    if (plan.status !== "draft") {
      report.push({ title: p.title, updated: 0, note: "לא טיוטה" });
      continue;
    }
    const ts = await db.select().from(planTopics).where(eq(planTopics.planId, plan.id)).orderBy(asc(planTopics.position));
    const ls = await db.select().from(planLessons).where(eq(planLessons.planId, plan.id)).orderBy(asc(planLessons.position));
    let n = 0;
    for (const x of p.lessons) {
      const topic = ts[x.t - 1];
      if (!topic) continue;
      const row = ls.filter((l) => l.topicId === topic.id)[x.l - 1];
      if (!row) continue;
      const name = x.name.trim();
      if (name === row.title) continue;
      // השם המלא נשמר בראש החומר היבש, פעם אחת.
      const full = row.title.startsWith("כותרת מלאה") ? "" : `כותרת מלאה\n${row.title}\n\n`;
      const background = row.background.startsWith("כותרת מלאה") ? row.background : full + row.background;
      await db.update(planLessons).set({ title: name, background }).where(eq(planLessons.id, row.id));
      n++;
    }
    report.push({ title: p.title, updated: n });
  }
  return Response.json({ report });
}

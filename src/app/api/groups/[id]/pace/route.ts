import { z } from "zod";
import { ownedGroup } from "@/lib/board";
import { numId, readJson, withTeacher } from "@/lib/http";
import { applyPace, loadPace, paceSummary } from "@/lib/pace";
import { getDb, tables } from "@/db";
import { eq } from "drizzle-orm";

// פעולות קצב: "אנחנו כאן" על שיעור, "השבוע לא נלמד", והדלקה או כיבוי של חשיפה אוטומטית לתלמידים.
const schema = z.object({
  here: z.number().int().positive().optional(),
  pauseWeek: z.boolean().optional(),
  autoReveal: z.boolean().optional(),
  skipExtensions: z.boolean().optional(),
});

async function sequenceIdOf(groupId: number) {
  const db = await getDb();
  const [seq] = await db.select({ id: tables.sequences.id }).from(tables.sequences).where(eq(tables.sequences.groupId, groupId)).limit(1);
  return seq.id;
}

export async function POST(req: Request, ctx: RouteContext<"/api/groups/[id]/pace">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => {
    const action = await readJson(req, schema);
    const group = await ownedGroup(numId(id), teacher.id);
    return paceSummary(await applyPace(await sequenceIdOf(group.id), action));
  });
}

export async function GET(_req: Request, ctx: RouteContext<"/api/groups/[id]/pace">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => {
    const group = await ownedGroup(numId(id), teacher.id);
    return paceSummary(await loadPace(await sequenceIdOf(group.id)));
  });
}

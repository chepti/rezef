import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { setStructure } from "@/lib/plans";

// סדר הנושאים והשיעורים בבת אחת. שיעור או נושא שלא מופיעים נמחקים.
const body = z.object({
  structure: z.array(z.object({ topicId: z.number().int(), lessonIds: z.array(z.number().int()) })).max(60),
});

export async function PUT(req: Request, ctx: RouteContext<"/api/plans/[id]/structure">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => setStructure(numId(id), t, (await readJson(req, body)).structure));
}

import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { addLesson } from "@/lib/plans";

export async function POST(req: Request, ctx: RouteContext<"/api/plan-topics/[id]/lessons">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => addLesson(numId(id), t, (await readJson(req, z.object({ title: z.string().max(200) }))).title));
}

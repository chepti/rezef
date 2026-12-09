import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { updateLesson } from "@/lib/plans";

const patch = z.object({
  title: z.string().max(200).optional(),
  goals: z.string().max(4000).optional(),
  background: z.string().max(20000).optional(),
  kind: z.enum(["core", "extension"]).optional(),
  hours: z.string().max(20).nullable().optional(),
});

export async function PATCH(req: Request, ctx: RouteContext<"/api/plan-lessons/[id]">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => updateLesson(numId(id), t, await readJson(req, patch)));
}

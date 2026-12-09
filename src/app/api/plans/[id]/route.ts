import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { deletePlan, getPlan, updatePlanMeta } from "@/lib/plans";

const patch = z.object({
  title: z.string().max(120).optional(),
  description: z.string().max(600).optional(),
  subject: z.string().max(60).nullable().optional(),
  grade: z.string().max(30).nullable().optional(),
  sector: z.string().max(40).nullable().optional(),
  textbook: z.string().max(120).nullable().optional(),
  status: z.enum(["draft", "published"]).optional(),
});

export async function GET(_req: Request, ctx: RouteContext<"/api/plans/[id]">) {
  const { id } = await ctx.params;
  return withTeacher((t) => getPlan(numId(id), t));
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/plans/[id]">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => updatePlanMeta(numId(id), t, await readJson(req, patch)));
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/plans/[id]">) {
  const { id } = await ctx.params;
  return withTeacher((t) => deletePlan(numId(id), t));
}

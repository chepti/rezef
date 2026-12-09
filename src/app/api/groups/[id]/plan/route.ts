import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { adoptPlan, personalPlanOfGroup } from "@/lib/plans";

// GET: הפריסות האישיות של הקבוצה. POST: בחירת פריסה מהקטלוג, נוצר העתק אישי לעריכה.
export async function GET(_req: Request, ctx: RouteContext<"/api/groups/[id]/plan">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => ({ plans: await personalPlanOfGroup(numId(id), t) }));
}

const adopt = z.object({ planId: z.number().int().positive(), replace: z.boolean().optional() });

export async function POST(req: Request, ctx: RouteContext<"/api/groups/[id]/plan">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => {
    const b = await readJson(req, adopt);
    return adoptPlan(b.planId, numId(id), t, { replace: b.replace });
  });
}

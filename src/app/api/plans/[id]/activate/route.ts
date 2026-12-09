import { numId, withTeacher } from "@/lib/http";
import { activatePlan } from "@/lib/plans";

// הפעלת הפריסה האישית: היא מתלבשת ברצף של הקבוצה.
export async function POST(_req: Request, ctx: RouteContext<"/api/plans/[id]/activate">) {
  const { id } = await ctx.params;
  return withTeacher((t) => activatePlan(numId(id), t));
}

import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { canEditPlans, HttpError } from "@/lib/session";
import { setGroupTemplate } from "@/lib/social";

// סימון הרצף כפריסה בספרייה. רק לעורכות פריסות (תפקיד בחומר פתוח) ולמנהלת.
const schema = z.object({ template: z.boolean() });

export async function POST(req: Request, ctx: RouteContext<"/api/groups/[id]/template">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => {
    if (!canEditPlans(teacher)) throw new HttpError(403, "רק עורכות פריסות יכולות להוסיף לספרייה");
    const { template } = await readJson(req, schema);
    await setGroupTemplate(numId(id), teacher.id, template);
  });
}

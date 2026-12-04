import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { applyTemplate } from "@/lib/library";

// החלת פריסה מהספרייה על הקבוצה: העתקה נקייה של נושאים, שיעורים ורקע.
const schema = z.object({ template: z.number().int().positive() });

export async function POST(req: Request, ctx: RouteContext<"/api/groups/[id]/apply-template">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => {
    const { template } = await readJson(req, schema);
    return applyTemplate(template, numId(id), teacher.id);
  });
}

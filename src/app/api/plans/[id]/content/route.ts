import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { replaceContent } from "@/lib/plans";

// החלפת כל התוכן בבת אחת (ביטול / חזרה על שינוי).
const lesson = z.object({
  title: z.string().max(200),
  goals: z.string().max(4000).optional(),
  background: z.string().max(20000).optional(),
  kind: z.string().optional(),
  hours: z.string().max(20).nullish(),
});
const body = z.object({ topics: z.array(z.object({ name: z.string().max(80), subtitle: z.string().max(300).optional(), lessons: z.array(lesson).max(200) })).max(60) });

export async function PUT(req: Request, ctx: RouteContext<"/api/plans/[id]/content">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => replaceContent(numId(id), t, (await readJson(req, body)).topics));
}

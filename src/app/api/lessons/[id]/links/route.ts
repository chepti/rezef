import { z } from "zod";
import { addLinksToLesson } from "@/lib/board";
import { numId, readJson, withTeacher } from "@/lib/http";

// links: קישור עם כותרת אופציונלית ("שם וקישור יחד"). urls: כתובות בלבד, והכותרת נשלפת מהדף.
const schema = z
  .object({
    urls: z.array(z.string().max(2000)).min(1).max(30).optional(),
    links: z.array(z.object({ url: z.string().max(2000), title: z.string().max(200).optional() })).min(1).max(30).optional(),
    index: z.number().int().min(0).optional(),
  })
  .refine((v) => v.urls || v.links, { message: "חסרים קישורים" });

export async function POST(req: Request, ctx: RouteContext<"/api/lessons/[id]/links">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => {
    const { urls, links, index } = await readJson(req, schema);
    const all = links ?? (urls ?? []).map((url) => ({ url, title: undefined }));
    const titles: Record<string, string> = {};
    for (const l of all) if (l.title?.trim()) titles[l.url.trim()] = l.title;
    return { added: await addLinksToLesson(numId(id), teacher.id, all.map((l) => l.url), index, titles) };
  });
}

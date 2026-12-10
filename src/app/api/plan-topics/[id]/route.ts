import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { renameTopic } from "@/lib/plans";

export async function PATCH(req: Request, ctx: RouteContext<"/api/plan-topics/[id]">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => {
    const b = await readJson(req, z.object({ name: z.string().max(80), subtitle: z.string().max(300).optional() }));
    return renameTopic(numId(id), t, b.name, b.subtitle);
  });
}

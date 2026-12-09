import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { renameTopic } from "@/lib/plans";

export async function PATCH(req: Request, ctx: RouteContext<"/api/plan-topics/[id]">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => renameTopic(numId(id), t, (await readJson(req, z.object({ name: z.string().max(80) }))).name));
}

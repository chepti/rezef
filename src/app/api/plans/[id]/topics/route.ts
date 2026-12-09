import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { addTopic } from "@/lib/plans";

export async function POST(req: Request, ctx: RouteContext<"/api/plans/[id]/topics">) {
  const { id } = await ctx.params;
  return withTeacher(async (t) => addTopic(numId(id), t, (await readJson(req, z.object({ name: z.string().max(80) }))).name));
}

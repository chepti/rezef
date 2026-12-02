import { z } from "zod";
import { numId, readJson, withTeacher } from "@/lib/http";
import { addEvent, EVENT_KINDS, listEvents } from "@/lib/timeline";

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(EVENT_KINDS),
  title: z.string().min(1).max(80),
});

export async function GET(_req: Request, ctx: RouteContext<"/api/groups/[id]/events">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => ({ events: await listEvents(numId(id), teacher.id) }));
}

export async function POST(req: Request, ctx: RouteContext<"/api/groups/[id]/events">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => {
    const input = await readJson(req, schema);
    return { event: await addEvent(numId(id), teacher.id, input) };
  });
}

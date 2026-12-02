import { numId, withTeacher } from "@/lib/http";
import { deleteEvent } from "@/lib/timeline";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/events/[id]">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => {
    await deleteEvent(numId(id), teacher.id);
  });
}

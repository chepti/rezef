import { getBoard } from "@/lib/board";
import { numId, withTeacher } from "@/lib/http";
import { canEditPlans } from "@/lib/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/groups/[id]/board">) {
  const { id } = await ctx.params;
  return withTeacher(async (teacher) => ({
    ...(await getBoard(numId(id), teacher.id)),
    viewer: { isEditor: canEditPlans(teacher), isAdmin: teacher.isAdmin, digest: !teacher.digestOptOut },
  }));
}

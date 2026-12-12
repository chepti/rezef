import { numId, withTeacher } from "@/lib/http";
import { listHelpRequests } from "@/lib/student";

// בקשות העזרה של התלמידים בקבוצה: פתוחות ומטופלות.
export async function GET(_req: Request, ctx: RouteContext<"/api/groups/[id]/help">) {
  const { id } = await ctx.params;
  return withTeacher((teacher) => listHelpRequests(numId(id), teacher.id));
}

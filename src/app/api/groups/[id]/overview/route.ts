import { numId, withTeacher } from "@/lib/http";
import { groupOverview } from "@/lib/overview";

// סיכום פעילות התלמידים בקבוצה: מטריצה, נושאים, מושגים, תלמידים ותובנות.
export async function GET(_req: Request, ctx: RouteContext<"/api/groups/[id]/overview">) {
  const { id } = await ctx.params;
  return withTeacher((teacher) => groupOverview(numId(id), teacher.id));
}

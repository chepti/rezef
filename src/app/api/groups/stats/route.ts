import { groupStats } from "@/lib/group-stats";
import { withTeacher } from "@/lib/http";

export async function GET() {
  return withTeacher(async (teacher) => groupStats(teacher.id));
}

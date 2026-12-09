import { withTeacher } from "@/lib/http";
import { canEditPlans } from "@/lib/session";

export async function GET() {
  return withTeacher(async (t) => ({ teacher: { id: t.id, displayName: t.displayName, isAdmin: t.isAdmin || process.env.DEV_LOGIN === "1", isEditor: canEditPlans(t) } }));
}

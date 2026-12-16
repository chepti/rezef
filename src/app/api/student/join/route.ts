import { z } from "zod";
import { readJson } from "@/lib/http";
import { joinGroup, peekGroup, withStudent } from "@/lib/student";

const schema = z.object({ code: z.string().min(4).max(12), nickname: z.string().min(1).max(40) });

export async function POST(req: Request) {
  return withStudent(async (student) => {
    const { code, nickname } = await readJson(req, schema);
    return joinGroup(student.id, code, nickname);
  });
}

// GET ?code=: שם הקבוצה והאם כבר חברים בה. קישור תלמידים עם קוד משתמש בזה כדי לדלג על הטופס.
export async function GET(req: Request) {
  return withStudent(async (student) => {
    const code = new URL(req.url).searchParams.get("code") ?? "";
    return peekGroup(student.id, code);
  });
}

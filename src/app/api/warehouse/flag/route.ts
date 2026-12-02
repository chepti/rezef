import { z } from "zod";
import { readJson, withTeacher } from "@/lib/http";
import { flagUnrelated, unflagUnrelated } from "@/lib/relevance";

const schema = z.object({ postId: z.number().int().positive(), context: z.string().min(1).max(300) });

// סימון פריט מהמאגר כ"לא קשור" להקשר החיפוש (שם השיעור, הנושא או מה שהוקלד).
export async function POST(req: Request) {
  return withTeacher(async (teacher) => {
    const { postId, context } = await readJson(req, schema);
    await flagUnrelated(teacher.id, postId, context);
  });
}

// ביטול הסימון.
export async function DELETE(req: Request) {
  return withTeacher(async (teacher) => {
    const { postId, context } = await readJson(req, schema);
    await unflagUnrelated(teacher.id, postId, context);
  });
}

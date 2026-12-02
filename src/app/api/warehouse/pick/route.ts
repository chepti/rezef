import { z } from "zod";
import { readJson, withTeacher } from "@/lib/http";
import { recordPick } from "@/lib/relevance";

const schema = z.object({ postId: z.number().int().positive(), context: z.string().min(1).max(300) });

// פריט מההצעות שנגרר אל שיעור: סימן חיובי להקשר החיפוש.
export async function POST(req: Request) {
  return withTeacher(async (teacher) => {
    const { postId, context } = await readJson(req, schema);
    await recordPick(teacher.id, postId, context);
  });
}

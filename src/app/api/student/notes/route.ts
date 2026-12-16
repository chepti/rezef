import { z } from "zod";
import { readJson } from "@/lib/http";
import { saveItemNote, withStudent } from "@/lib/student";

const schema = z.object({
  lessonItemId: z.number().int().positive(),
  note: z.string().max(2000),
  stars: z.number().int().min(1).max(5).nullable(),
});

// פתק פרטי של התלמיד ליד פריט: הערה לעצמו ודירוג. נשמר לתלמיד בלבד.
export async function POST(req: Request) {
  return withStudent(async (student) => {
    const { lessonItemId, note, stars } = await readJson(req, schema);
    await saveItemNote(student.id, lessonItemId, note, stars);
  });
}

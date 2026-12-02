import { z } from "zod";
import { readJson, withTeacher } from "@/lib/http";
import { setLessonsOpen } from "@/lib/student";

const schema = z.object({ lessonIds: z.array(z.number().int().positive()).min(1).max(200), open: z.boolean() });

// פתיחה או סגירה של כמה שיעורים לתלמידים בבת אחת.
export async function POST(req: Request) {
  return withTeacher(async (teacher) => {
    const { lessonIds, open } = await readJson(req, schema);
    await setLessonsOpen(lessonIds, teacher.id, open);
  });
}

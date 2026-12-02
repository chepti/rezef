import { z } from "zod";
import { readJson } from "@/lib/http";
import { setItemSeen, withStudent } from "@/lib/student";

const schema = z.object({ lessonItemId: z.number().int().positive(), seen: z.boolean() });

// התלמיד מסמן לעצמו שכבר צפה בפריט (או מבטל את הסימון).
export async function POST(req: Request) {
  return withStudent(async (student) => {
    const { lessonItemId, seen } = await readJson(req, schema);
    await setItemSeen(student.id, lessonItemId, seen);
  });
}

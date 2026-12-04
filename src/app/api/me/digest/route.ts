import { z } from "zod";
import { readJson, withTeacher } from "@/lib/http";
import { setDigestOptOut } from "@/lib/digest";

// הפעלה או הפסקה של מייל מוצאי השבת למורה המחוברת.
const schema = z.object({ on: z.boolean() });

export async function POST(req: Request) {
  return withTeacher(async (teacher) => {
    const { on } = await readJson(req, schema);
    await setDigestOptOut([teacher.id], !on);
  });
}

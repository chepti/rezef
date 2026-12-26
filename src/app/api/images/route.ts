import { z } from "zod";
import { appUrl } from "@/lib/auth";
import { readJson, withTeacher } from "@/lib/http";
import { saveImage } from "@/lib/uploads";

const schema = z.object({ dataUrl: z.string().min(30).max(4_300_000) });

// תמונה שהמורה מעלה לטופס הפרסום (כשאי אפשר להוריד את התמונה מהקישור).
export async function POST(req: Request) {
  return withTeacher(async (teacher) => {
    const { dataUrl } = await readJson(req, schema);
    return { url: await saveImage(teacher.id, appUrl(req), dataUrl) };
  });
}

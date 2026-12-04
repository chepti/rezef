import { type NextRequest } from "next/server";
import { numId, withTeacher } from "@/lib/http";
import { listTemplates, templatePreview } from "@/lib/library";

// ספריית הפריסות. ?preview=<groupId> מחזיר את הנושאים ושמות השיעורים של פריסה אחת.
export async function GET(req: NextRequest) {
  const preview = req.nextUrl.searchParams.get("preview");
  return withTeacher(async () => (preview ? templatePreview(numId(preview)) : { templates: await listTemplates() }));
}

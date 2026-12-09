import { type NextRequest } from "next/server";
import { z } from "zod";
import { readJson, withTeacher } from "@/lib/http";
import { isPlanEditor, listCatalog, writePlan } from "@/lib/plans";
import { HttpError } from "@/lib/session";

// קטלוג הפריסות השנתיות. מסננים: subject, grade, sector, textbook, q.
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  return withTeacher((t) =>
    listCatalog(t, {
      subject: p.get("subject") ?? undefined,
      grade: p.get("grade") ?? undefined,
      sector: p.get("sector") ?? undefined,
      textbook: p.get("textbook") ?? undefined,
      q: p.get("q") ?? undefined,
    }),
  );
}

const create = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(600).optional(),
  subject: z.string().max(60).nullish(),
  grade: z.string().max(30).nullish(),
  sector: z.string().max(40).nullish(),
  textbook: z.string().max(120).nullish(),
});

// פריסה חדשה בקטלוג (למי שיש הרשאת עריכת פריסות), מתחילה כטיוטה עם נושא אחד.
export async function POST(req: Request) {
  return withTeacher(async (t) => {
    if (!isPlanEditor(t)) throw new HttpError(403, "הוספה לקטלוג דורשת הרשאת עריכת פריסות");
    const body = await readJson(req, create);
    const id = await writePlan({ scope: "catalog", ownerTeacherId: t.id, status: "draft" }, { ...body, topics: [{ name: "נושא 1", lessons: [{ title: "שיעור 1" }] }] });
    return { id };
  });
}

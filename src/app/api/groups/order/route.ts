import { z } from "zod";
import { reorderGroups } from "@/lib/board";
import { readJson, withTeacher } from "@/lib/http";

const schema = z.object({ ids: z.array(z.number().int()).max(500) });

export async function PUT(req: Request) {
  return withTeacher(async (teacher) => {
    const { ids } = await readJson(req, schema);
    await reorderGroups(teacher.id, ids);
  });
}

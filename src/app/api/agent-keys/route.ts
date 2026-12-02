import { z } from "zod";
import { createAgentKey, listAgentKeys } from "@/lib/agent-keys";
import { readJson, withTeacher } from "@/lib/http";
import { HttpError, isAgentAuthed } from "@/lib/session";

// ניהול מפתחות: רק מכניסה רגילה של המורה, לא באמצעות מפתח סוכן.
export const GET = () =>
  withTeacher(async (t) => {
    if (isAgentAuthed(t)) throw new HttpError(403, "ניהול מפתחות אפשרי רק מהאתר");
    return { keys: await listAgentKeys(t.id) };
  });

export const POST = (req: Request) =>
  withTeacher(async (t) => {
    if (isAgentAuthed(t)) throw new HttpError(403, "ניהול מפתחות אפשרי רק מהאתר");
    const { label } = await readJson(req, z.object({ label: z.string().max(60).default("") }));
    return createAgentKey(t.id, label);
  });

import { revokeAgentKey } from "@/lib/agent-keys";
import { numId, withTeacher } from "@/lib/http";
import { HttpError, isAgentAuthed } from "@/lib/session";

export const DELETE = (_req: Request, ctx: { params: Promise<{ id: string }> }) =>
  withTeacher(async (t) => {
    if (isAgentAuthed(t)) throw new HttpError(403, "ניהול מפתחות אפשרי רק מהאתר");
    await revokeAgentKey(t.id, numId((await ctx.params).id));
  });

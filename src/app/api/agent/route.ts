import { headers } from "next/headers";
import { appUrl } from "@/lib/auth";
import { helpDoc } from "@/lib/agent-help";
import { compactState, envelopeSchema, groupsOverview, resolveGroup, runOps, Workspace, AgentError } from "@/lib/agent-ops";
import { teacherForKey } from "@/lib/agent-keys";
import { listCatalog } from "@/lib/plans";
import { errorResponse, HttpError, keyFromHeaders, requireTeacher, type Teacher } from "@/lib/session";

// ממשק לסוכנים. help פתוח; כל השאר דורש מפתח (X-Key / Bearer / ?key=) או כניסה רגילה של המורה.
async function teacherFor(url: URL): Promise<Teacher> {
  const key = keyFromHeaders(await headers()) ?? url.searchParams.get("key");
  if (key) {
    const t = await teacherForKey(key.trim());
    if (!t) throw new HttpError(401, "מפתח הסוכן לא תקין או שבוטל");
    return t;
  }
  return requireTeacher();
}

function agentError(e: unknown): Response {
  if (e instanceof AgentError) return Response.json({ ok: false, error: e.message, ...e.extra }, { status: 400 });
  return errorResponse(e);
}

const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" } });

export async function GET(req: Request) {
  await headers(); // הבקשה דינמית
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "help";
  try {
    if (action === "help") return json(helpDoc(appUrl(req)));
    const teacher = await teacherFor(url);
    if (action === "groups") return json({ groups: await groupsOverview(teacher.id) });
    if (action === "plans" || action === "library") {
      const sp = url.searchParams;
      const { plans, facets } = await listCatalog(teacher, { subject: sp.get("subject") ?? undefined, grade: sp.get("grade") ?? undefined, sector: sp.get("sector") ?? undefined, textbook: sp.get("textbook") ?? undefined, q: sp.get("q") ?? undefined });
      return json({ plans: plans.map((p) => ({ id: p.id, title: p.title, subject: p.subject ?? undefined, grade: p.grade ?? undefined, sector: p.sector ?? undefined, textbook: p.textbook ?? undefined, topics: p.topics, lessons: p.lessons })), filters: facets });
    }
    if (action === "state") {
      const ref = url.searchParams.get("group");
      const group = await resolveGroup(teacher.id, ref && /^\d+$/.test(ref) ? Number(ref) : ref ?? undefined);
      return json(await compactState(teacher.id, group.id));
    }
    return Response.json({ error: `פעולה לא מוכרת: ${action}. ראו ?action=help` }, { status: 400 });
  } catch (e) {
    return agentError(e);
  }
}

export async function POST(req: Request) {
  await headers();
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "ops";
  try {
    if (action !== "ops") return Response.json({ error: "ב-POST רק ?action=ops. ראו ?action=help" }, { status: 400 });
    const teacher = await teacherFor(url);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new HttpError(400, "גוף הבקשה אינו JSON תקין");
    }
    const parsed = envelopeSchema.safeParse(body);
    if (!parsed.success) throw new HttpError(400, `מבנה הבקשה לא תקין: ${parsed.error.issues[0]?.path.join(".") || "ops"} — ${parsed.error.issues[0]?.message}. ראו ?action=help`);
    const g = parsed.data.group;
    const group = await resolveGroup(teacher.id, typeof g === "object" && g && "match" in g ? g : g);
    const ws = new Workspace(teacher.id, group.id, appUrl(req));
    const results = await runOps(ws, parsed.data.ops, parsed.data.stop_on_error ?? false);
    const failed = results.filter((r) => !r.ok).length;
    return json({ ok: failed === 0, group: { id: group.id, name: group.name }, results, summary: { ok: results.length - failed, failed } });
  } catch (e) {
    return agentError(e);
  }
}

export async function OPTIONS() {
  return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "x-key, content-type, authorization", "access-control-allow-methods": "GET, POST, OPTIONS" } });
}

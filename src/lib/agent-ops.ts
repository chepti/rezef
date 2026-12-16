import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, tables } from "@/db";
import {
  addCrossLinks,
  addLesson,
  addLinksToLesson,
  createTopic,
  deleteLesson,
  deleteLessonItem,
  getBoard,
  listGroups,
  moveLessonItem,
  updateItem,
  updateLesson,
  updateLessonItem,
  updateTopic,
} from "./board";
import { activatePlan, adoptPlan, listCatalog } from "./plans";
import { applyPace } from "./pace";
import { setLessonOpen } from "./student";
import { addImageToLesson } from "./uploads";
import { CONTENT_TYPES } from "./unfurl";
import { HttpError } from "./session";

export const PHASES = ["הקניה", "תרגול", "הערכה", "רקע", "העשרה"] as const;
export const DURATIONS = ["five", "quarter", "half", "lesson", "double"] as const;
export const LEVELS = ["base", "mid", "advanced"] as const;
export const MAX_OPS = 50;

// ---------- שגיאות עם מועמדים ----------

export class AgentError extends Error {
  constructor(
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

type Board = Awaited<ReturnType<typeof getBoard>>;
type Candidate = { id: number; title: string; where?: string };

// ---------- התאמה לפי שם קריא ----------

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// מזהה מספרי, מחרוזת, או {match}. התאמה מדויקת קודמת להכלה, והכלה למילים בודדות.
// כמה מועמדים: שגיאה עם הרשימה, כדי שהסוכן יבחר לפי מזהה.
function pick(kind: string, ref: unknown, pool: Candidate[]): Candidate {
  if (typeof ref === "number") {
    const hit = pool.find((c) => c.id === ref);
    if (!hit) throw new AgentError(`${kind} ${ref} לא נמצא`, { code: "not_found" });
    return hit;
  }
  const text = typeof ref === "string" ? ref : ref && typeof ref === "object" ? String((ref as { match?: unknown }).match ?? "") : "";
  const q = norm(text);
  if (!q) throw new AgentError(`חסר ${kind}`, { code: "missing" });
  const exact = pool.filter((c) => norm(c.title) === q);
  if (exact.length === 1) return exact[0];
  const words = q.split(" ");
  const loose = (exact.length ? exact : pool.filter((c) => norm(c.title).includes(q))).length
    ? exact.length
      ? exact
      : pool.filter((c) => norm(c.title).includes(q))
    : pool.filter((c) => words.every((w) => norm(c.title).includes(w)));
  if (loose.length === 1) return loose[0];
  if (loose.length === 0) {
    throw new AgentError(`לא נמצא ${kind} שמתאים ל"${text}"`, { code: "not_found", candidates: pool.slice(0, 15) });
  }
  throw new AgentError(`"${text}" מתאים ליותר מ${kind} אחד. בחרו לפי מזהה מתוך candidates`, { code: "ambiguous", candidates: loose.slice(0, 15) });
}

// ---------- סביבת עבודה לבקשה אחת ----------

export class Workspace {
  private board: Board | null = null;
  constructor(
    public teacherId: number,
    public groupId: number,
    public origin: string,
  ) {}
  async get(): Promise<Board> {
    return (this.board ??= await getBoard(this.groupId, this.teacherId));
  }
  dirty() {
    this.board = null;
  }
  async teacher() {
    const db = await getDb();
    const [t] = await db.select().from(tables.teachers).where(eq(tables.teachers.id, this.teacherId)).limit(1);
    if (!t) throw new HttpError(404, "המורה לא נמצאה");
    return t;
  }
  async topic(ref: unknown) {
    const b = await this.get();
    return pick("נושא", ref, b.topics.map((t) => ({ id: t.id, title: t.name })));
  }
  async lesson(ref: unknown, topicRef?: unknown) {
    const b = await this.get();
    const topicId = topicRef !== undefined ? (await this.topic(topicRef)).id : null;
    const names = new Map(b.topics.map((t) => [t.id, t.name]));
    return pick(
      "שיעור",
      ref,
      b.lessons.filter((l) => topicId == null || l.topicId === topicId).map((l) => ({ id: l.id, title: l.title, where: names.get(l.topicId ?? -1) })),
    );
  }
  // פריט בתוך שיעור (השמה), לפי שם הפריט. lessonRef מצמצם לשיעור אחד.
  async item(ref: unknown, lessonRef?: unknown) {
    const b = await this.get();
    const lessonId = lessonRef !== undefined ? (await this.lesson(lessonRef)).id : null;
    const pool: Candidate[] = [];
    for (const l of b.lessons) {
      if (lessonId != null && l.id !== lessonId) continue;
      for (const li of l.items) pool.push({ id: li.id, title: li.item.title, where: l.title });
    }
    return pick("פריט", ref, pool);
  }
}

// ---------- מבנה הפעולות ----------

const refSchema = z.union([z.number().int().positive(), z.string().min(1).max(200), z.object({ match: z.string().min(1).max(200) })]);
const urls = z.array(z.string().url().max(2000)).min(1).max(30);
const itemFields = {
  type: z.enum(CONTENT_TYPES).optional(),
  phase: z.enum(PHASES).nullable().optional(),
  duration: z.enum(DURATIONS).nullable().optional(),
  level: z.enum(LEVELS).nullable().optional(),
  note: z.string().max(2000).optional(),
  assignment: z.boolean().optional(),
  featured: z.boolean().optional(),
  session_break: z.boolean().optional(),
};

const opSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add_topic"), name: z.string().min(1).max(80) }),
  z.object({ op: z.literal("rename_topic"), topic: refSchema, name: z.string().min(1).max(80) }),
  z.object({ op: z.literal("add_lesson"), title: z.string().min(1).max(80), topic: refSchema.optional(), goals: z.string().max(1500).optional() }),
  z.object({
    op: z.literal("update_lesson"),
    lesson: refSchema,
    topic_of_lesson: refSchema.optional(),
    title: z.string().min(1).max(80).optional(),
    goals: z.string().max(1500).optional(),
    recap: z.string().max(1500).optional(),
    move_to_topic: refSchema.optional(),
    index: z.number().int().min(0).optional(),
    extension: z.boolean().optional(),
    skipped: z.boolean().optional(),
  }),
  z.object({ op: z.literal("set_here"), lesson: refSchema }),
  z.object({ op: z.literal("auto_reveal"), on: z.boolean() }),
  z.object({ op: z.literal("apply_plan"), plan: refSchema }),
  z.object({ op: z.literal("delete_lesson"), lesson: refSchema }),
  z.object({ op: z.literal("open_lesson"), lesson: refSchema, open: z.boolean() }),
  z.object({ op: z.literal("add_links"), lesson: refSchema, urls, titles: z.record(z.string(), z.string().max(200)).optional(), index: z.number().int().min(0).optional(), ...itemFields }),
  z.object({
    op: z.literal("add_image"),
    lesson: refSchema,
    data_url: z.string().min(30).max(4_300_000),
    name: z.string().max(200).optional(),
    index: z.number().int().min(0).optional(),
    ...itemFields,
  }),
  z.object({
    op: z.literal("update_item"),
    item: refSchema,
    lesson: refSchema.optional(),
    title: z.string().min(1).max(200).optional(),
    ...itemFields,
  }),
  z.object({ op: z.literal("move_item"), item: refSchema, lesson: refSchema.optional(), to_lesson: refSchema, index: z.number().int().min(0).optional() }),
  z.object({ op: z.literal("delete_item"), item: refSchema, lesson: refSchema.optional() }),
  z.object({ op: z.literal("add_general_links"), urls, topic: refSchema.optional() }),
]);

export type AgentOp = z.infer<typeof opSchema>;

export const envelopeSchema = z.object({
  group: refSchema.optional(),
  stop_on_error: z.boolean().optional(),
  ops: z.array(z.record(z.string(), z.unknown())).min(1).max(MAX_OPS),
});

// הגדרת שדות הפריט שחלים על פריטים חדשים שנוצרו (קישורים או תמונה).
async function applyItemFields(teacherId: number, created: Array<{ id: number; itemId: number }>, f: Partial<Record<"type" | "phase" | "duration" | "level" | "note" | "assignment" | "featured" | "session_break", unknown>>) {
  for (const c of created) {
    if (f.type !== undefined) await updateItem(c.itemId, teacherId, { contentType: f.type as string });
    const patch: Parameters<typeof updateLessonItem>[2] = {};
    if (f.phase !== undefined) patch.phase = f.phase as string | null;
    if (f.duration !== undefined) patch.duration = f.duration as string | null;
    if (f.level !== undefined) patch.level = f.level as string | null;
    if (f.note !== undefined) patch.note = f.note as string;
    if (f.assignment !== undefined) patch.isAssignment = f.assignment as boolean;
    if (f.featured !== undefined) patch.featured = f.featured as boolean;
    if (f.session_break !== undefined) patch.sessionBreak = f.session_break as boolean;
    if (Object.keys(patch).length) await updateLessonItem(c.id, teacherId, patch);
  }
}

async function run(ws: Workspace, op: AgentOp): Promise<Record<string, unknown>> {
  const tid = ws.teacherId;
  switch (op.op) {
    case "add_topic": {
      const t = await createTopic(ws.groupId, tid, op.name);
      ws.dirty();
      return { topic_id: t.id, note: "נוצר גם שיעור ריק בשם \"שיעור 1\" בנושא" };
    }
    case "rename_topic": {
      const t = await ws.topic(op.topic);
      await updateTopic(t.id, tid, { name: op.name });
      ws.dirty();
      return { topic_id: t.id };
    }
    case "add_lesson": {
      const topicId = op.topic !== undefined ? (await ws.topic(op.topic)).id : undefined;
      const l = await addLesson(ws.groupId, tid, { title: op.title, topicId });
      if (op.goals) await updateLesson(l.id, tid, { goals: op.goals });
      ws.dirty();
      return { lesson_id: l.id };
    }
    case "update_lesson": {
      const l = await ws.lesson(op.lesson, op.topic_of_lesson);
      const patch: Parameters<typeof updateLesson>[2] = {};
      if (op.title !== undefined) patch.title = op.title;
      if (op.goals !== undefined) patch.goals = op.goals;
      if (op.recap !== undefined) patch.recap = op.recap;
      if (op.index !== undefined) patch.index = op.index;
      if (op.move_to_topic !== undefined) patch.topicId = (await ws.topic(op.move_to_topic)).id;
      if (op.extension !== undefined) patch.kind = op.extension ? "extension" : "core";
      if (op.skipped !== undefined) patch.skipped = op.skipped;
      await updateLesson(l.id, tid, patch);
      ws.dirty();
      return { lesson_id: l.id };
    }
    case "set_here": {
      const l = await ws.lesson(op.lesson);
      await applyPace((await ws.get()).sequence.id, { here: l.id });
      ws.dirty();
      return { lesson_id: l.id, note: "השיעור נקבע לשבוע הנוכחי, והשאר מתפרסים ממנו" };
    }
    case "auto_reveal": {
      await applyPace((await ws.get()).sequence.id, { autoReveal: op.on });
      ws.dirty();
      return { auto_reveal: op.on };
    }
    case "apply_plan": {
      const { plans: all } = await listCatalog(await ws.teacher(), {});
      const p = pick("פריסה", op.plan, all.map((x) => ({ id: x.id, title: x.title, where: [x.subject, x.grade].filter(Boolean).join(" ") })));
      const teacher = await ws.teacher();
      const { planId } = await adoptPlan(p.id, ws.groupId, teacher, { replace: true });
      const res = await activatePlan(planId, teacher);
      ws.dirty();
      return { plan: p.title, ...res };
    }
    case "delete_lesson": {
      const l = await ws.lesson(op.lesson);
      await deleteLesson(l.id, tid);
      ws.dirty();
      return { deleted: l.title, note: "הפריטים נשארים אצל המורה ב\"שלי\"; הגשות תלמידים לשיעור נמחקו" };
    }
    case "open_lesson": {
      const l = await ws.lesson(op.lesson);
      await setLessonOpen(l.id, tid, op.open);
      ws.dirty();
      return { lesson_id: l.id, open: op.open };
    }
    case "add_links": {
      const l = await ws.lesson(op.lesson);
      const created = await addLinksToLesson(l.id, tid, op.urls, op.index, op.titles);
      await applyItemFields(tid, created, op);
      ws.dirty();
      return { lesson_id: l.id, item_ids: created.map((c) => c.id) };
    }
    case "add_image": {
      const l = await ws.lesson(op.lesson);
      const res = await addImageToLesson(l.id, tid, ws.origin, { dataUrl: op.data_url, name: op.name ?? "", index: op.index });
      ws.dirty();
      // הפונקציה מחזירה את מזהה הפריט במאגר; את מזהה ההשמה בשיעור מאתרים בלוח.
      const placed = (await ws.get()).lessons.find((x) => x.id === l.id)?.items.find((x) => x.itemId === res.itemId);
      if (!placed) throw new AgentError("התמונה הועלתה אך לא נמצאה בשיעור", { code: "server_error" });
      await applyItemFields(tid, [{ id: placed.id, itemId: placed.itemId }], op);
      ws.dirty();
      return { lesson_id: l.id, item_ids: [placed.id], url: res.url };
    }
    case "update_item": {
      const li = await ws.item(op.item, op.lesson);
      const board = await ws.get();
      const placed = board.lessons.flatMap((l) => l.items).find((x) => x.id === li.id);
      if (!placed) throw new AgentError("הפריט לא נמצא", { code: "not_found" });
      if (op.title !== undefined || op.type !== undefined) {
        await updateItem(placed.itemId, tid, { title: op.title, contentType: op.type });
      }
      const patch: Parameters<typeof updateLessonItem>[2] = {};
      if (op.phase !== undefined) patch.phase = op.phase;
      if (op.duration !== undefined) patch.duration = op.duration;
      if (op.level !== undefined) patch.level = op.level;
      if (op.note !== undefined) patch.note = op.note;
      if (op.assignment !== undefined) patch.isAssignment = op.assignment;
      if (op.featured !== undefined) patch.featured = op.featured;
      if (op.session_break !== undefined) patch.sessionBreak = op.session_break;
      if (Object.keys(patch).length) await updateLessonItem(li.id, tid, patch);
      ws.dirty();
      return { item_id: li.id };
    }
    case "move_item": {
      const li = await ws.item(op.item, op.lesson);
      const to = await ws.lesson(op.to_lesson);
      await moveLessonItem(li.id, tid, to.id, op.index ?? 9999);
      ws.dirty();
      return { item_id: li.id, lesson_id: to.id };
    }
    case "delete_item": {
      const li = await ws.item(op.item, op.lesson);
      await deleteLessonItem(li.id, tid);
      ws.dirty();
      return { deleted: li.title, note: "הפריט הוסר מהשיעור ונשאר אצל המורה ב\"שלי\"" };
    }
    case "add_general_links": {
      const topicId = op.topic !== undefined ? (await ws.topic(op.topic)).id : undefined;
      const created = await addCrossLinks(ws.groupId, tid, op.urls, topicId);
      ws.dirty();
      return { cross_ids: created.map((c) => c.id) };
    }
  }
}

export type OpResult = { i: number; op: string; ok: boolean; error?: string; code?: string; candidates?: unknown; [k: string]: unknown };

// מריץ את כל הפעולות לפי הסדר. כל פעולה מדווחת לחוד; כשל לא עוצר את האחרות (אלא אם stop_on_error).
export async function runOps(ws: Workspace, rawOps: Array<Record<string, unknown>>, stopOnError: boolean): Promise<OpResult[]> {
  const results: OpResult[] = [];
  for (let i = 0; i < rawOps.length; i++) {
    const name = String(rawOps[i].op ?? "");
    const parsed = opSchema.safeParse(rawOps[i]);
    let r: OpResult;
    // שדה שלא מוכר לפעולה הוא כנראה שגיאת כתיב: מדווחים במקום להתעלם בשקט.
    const spec = opSchema.options.find((o) => o.shape.op.value === name);
    const extra = spec ? Object.keys(rawOps[i]).filter((k) => !(k in spec.shape)) : [];
    if (parsed.success && extra.length) {
      r = { i, op: name, ok: false, code: "invalid", error: `שדה לא מוכר: ${extra.join(", ")}. השדות של ${name}: ${Object.keys(spec!.shape).filter((k) => k !== "op").join(", ")}` };
    } else if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.length ? issue.path.join(".") : "op";
      const known = opSchema.options.some((o) => o.shape.op.value === name);
      r = {
        i,
        op: name,
        ok: false,
        code: known ? "invalid" : "unknown_op",
        error: known ? `${where}: ${issue?.message ?? "ערך לא תקין"}` : `פעולה לא מוכרת: "${name}". הרשימה ב-?action=help`,
      };
    } else {
      try {
        r = { i, op: name, ok: true, ...(await run(ws, parsed.data)) };
      } catch (e) {
        if (e instanceof AgentError) r = { i, op: name, ok: false, error: e.message, ...e.extra };
        else if (e instanceof HttpError) r = { i, op: name, ok: false, code: "rejected", error: e.message };
        else {
          console.error(e);
          r = { i, op: name, ok: false, code: "server_error", error: "שגיאת שרת" };
        }
      }
    }
    results.push(r);
    if (!r.ok && stopOnError) {
      for (let j = i + 1; j < rawOps.length; j++) results.push({ i: j, op: String(rawOps[j].op ?? ""), ok: false, code: "skipped", error: "לא בוצעה (stop_on_error)" });
      break;
    }
  }
  return results;
}

// ---------- בחירת קבוצה ----------

export async function resolveGroup(teacherId: number, ref: unknown) {
  const all = await listGroups(teacherId);
  const pool = all.map((g) => ({ id: g.id, title: g.name, where: [g.className, g.subjectName].filter(Boolean).join(" · ") }));
  if (ref === undefined || ref === null || ref === "") {
    if (all.length === 1) return all[0];
    if (all.length === 0) throw new AgentError("אין למורה קבוצות. אפשר ליצור אחת באתר", { code: "no_groups" });
    throw new AgentError("יש כמה קבוצות. ציינו group (מזהה או חלק מהשם)", { code: "group_required", candidates: pool });
  }
  const hit = pick("קבוצה", ref, pool);
  return all.find((g) => g.id === hit.id)!;
}

// ---------- תמונת מצב קומפקטית ----------

const clip = (s: string | null | undefined, n: number) => (s && s.length > n ? s.slice(0, n) + "…" : s || undefined);

export async function compactState(teacherId: number, groupId: number) {
  const b = await getBoard(groupId, teacherId);
  const g = b.group;
  return {
    group: { id: g.id, name: g.name, class: g.className ?? undefined, subject: g.subjectName ?? undefined, join_code: g.joinCode },
    current_topic: b.sequence.currentTopicId ?? undefined,
    this_week: b.pace?.thisWeek,
    here_lesson: b.pace?.hereLessonId ?? undefined,
    auto_reveal: b.pace?.autoRevealSince ? true : undefined,
    topics: b.topics.map((t) => ({
      id: t.id,
      name: t.name,
      lessons: b.lessons
        .filter((l) => l.topicId === t.id)
        .map((l) => ({
          id: l.id,
          title: l.title,
          open: l.openedAt ? true : undefined,
          week: l.week ?? undefined,
          extension: l.kind === "extension" ? true : undefined,
          skipped: l.skipped ? true : undefined,
          hours: l.hours ?? undefined,
          goals: clip(l.goals, 120),
          items: l.items.map((li) => ({
            id: li.id,
            title: li.item.title,
            type: li.item.contentType ?? undefined,
            phase: li.phase ?? undefined,
            duration: li.duration ?? undefined,
            assignment: li.isAssignment ? true : undefined,
            session_break: li.sessionBreak ? true : undefined,
            note: clip(li.note, 80),
          })),
        })),
    })),
    general_links: b.crossItems.map((c) => ({ id: c.id, title: c.item.title, topic: c.topicId ?? undefined })),
  };
}

export async function groupsOverview(teacherId: number) {
  const gs = await listGroups(teacherId);
  return gs.map((g) => ({ id: g.id, name: g.name, class: g.className ?? undefined, subject: g.subjectName ?? undefined }));
}

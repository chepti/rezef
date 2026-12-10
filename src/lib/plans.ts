import { and, asc, count, desc, eq, inArray, max } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { ownedGroup, TOPIC_COLORS } from "./board";
import { randomUUID } from "node:crypto";
import { canEditPlans, HttpError, type Teacher } from "./session";

const newNoteUrl = () => `rezef:note:${randomUUID()}`;

const { plans, planTopics, planLessons, teachers, sequences, topics, lessons, items, lessonItems } = tables;

export type PlanRow = typeof plans.$inferSelect;

export type PlanFull = {
  plan: PlanRow & { ownerName?: string };
  canEdit: boolean;
  topics: Array<{
    id: number;
    name: string;
    subtitle: string;
    lessons: Array<{ id: number; title: string; goals: string; background: string; kind: string; hours: string | null }>;
  }>;
};

export type CatalogFilters = { subject?: string; grade?: string; sector?: string; textbook?: string; q?: string };

const clip = (s: string | null | undefined, n: number) => (s ?? "").trim().slice(0, n);
const opt = (s: string | null | undefined, n: number) => clip(s, n) || null;

export const isPlanEditor = canEditPlans;

// הרשאת עריכה: פריסה אישית — הבעלים, כל עוד לא הופעלה. פריסה בקטלוג — הבעלים או עורכת פריסות.
export function canEditPlan(plan: PlanRow, t: Teacher) {
  if (plan.scope === "personal") return plan.ownerTeacherId === t.id && !plan.activatedAt;
  return isPlanEditor(t);
}

async function loadPlan(planId: number): Promise<PlanRow> {
  const db = await getDb();
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
  if (!plan) throw new HttpError(404, "הפריסה לא נמצאה");
  return plan;
}

// קריאה: פריסה בקטלוג שפורסמה פתוחה לכל מורה; טיוטה — למי שיש לה הרשאת עריכת פריסות; אישית — לבעלים בלבד.
async function readablePlan(planId: number, t: Teacher): Promise<PlanRow> {
  const plan = await loadPlan(planId);
  if (plan.scope === "personal") {
    if (plan.ownerTeacherId !== t.id) throw new HttpError(404, "הפריסה לא נמצאה");
  } else if (plan.status !== "published" && !isPlanEditor(t)) {
    throw new HttpError(404, "הפריסה לא נמצאה");
  }
  return plan;
}

async function editablePlan(planId: number, t: Teacher): Promise<PlanRow> {
  const plan = await readablePlan(planId, t);
  if (!canEditPlan(plan, t)) {
    throw new HttpError(plan.activatedAt ? 409 : 403, plan.activatedAt ? "הפריסה כבר הופעלה ברצף" : "אין הרשאה לערוך את הפריסה");
  }
  return plan;
}

const touch = async (planId: number) => {
  const db = await getDb();
  await db.update(plans).set({ updatedAt: new Date() }).where(eq(plans.id, planId));
};

// ---- קטלוג ----

export async function listCatalog(t: Teacher, f: CatalogFilters = {}) {
  const db = await getDb();
  const rows = await db
    .select({ plan: plans, ownerName: teachers.displayName })
    .from(plans)
    .innerJoin(teachers, eq(teachers.id, plans.ownerTeacherId))
    .where(eq(plans.scope, "catalog"))
    .orderBy(asc(plans.subject), asc(plans.grade), asc(plans.title));
  const visible = rows.filter((r) => r.plan.status === "published" || isPlanEditor(t));
  const ids = visible.map((r) => r.plan.id);
  const tc = ids.length
    ? await db.select({ id: planTopics.planId, n: count() }).from(planTopics).where(inArray(planTopics.planId, ids)).groupBy(planTopics.planId)
    : [];
  const lc = ids.length
    ? await db.select({ id: planLessons.planId, n: count() }).from(planLessons).where(inArray(planLessons.planId, ids)).groupBy(planLessons.planId)
    : [];
  const tn = new Map(tc.map((r) => [r.id, r.n]));
  const ln = new Map(lc.map((r) => [r.id, r.n]));

  const all = visible.map((r) => ({
    id: r.plan.id,
    title: r.plan.title,
    description: r.plan.description,
    subject: r.plan.subject,
    grade: r.plan.grade,
    sector: r.plan.sector,
    textbook: r.plan.textbook,
    status: r.plan.status,
    ownerName: r.ownerName,
    topics: tn.get(r.plan.id) ?? 0,
    lessons: ln.get(r.plan.id) ?? 0,
    canEdit: canEditPlan(r.plan, t),
  }));

  const q = f.q?.trim().toLowerCase();
  const match = (p: (typeof all)[number], skip?: keyof CatalogFilters) =>
    (skip === "subject" || !f.subject || p.subject === f.subject) &&
    (skip === "grade" || !f.grade || p.grade === f.grade) &&
    (skip === "sector" || !f.sector || p.sector === f.sector) &&
    (skip === "textbook" || !f.textbook || p.textbook === f.textbook) &&
    (!q || `${p.title} ${p.description} ${p.textbook ?? ""}`.toLowerCase().includes(q));
  const facet = (key: "subject" | "grade" | "sector" | "textbook") =>
    [...new Set(all.filter((p) => match(p, key)).map((p) => p[key]).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, "he"));

  return {
    plans: all.filter((p) => match(p)),
    // אפשרויות הסינון נגזרות ממה שיש בפועל בקטלוג, ובכל פעם מחושבות לפי שאר המסננים.
    facets: { subject: facet("subject"), grade: facet("grade"), sector: facet("sector"), textbook: facet("textbook") },
  };
}

export async function getPlan(planId: number, t: Teacher): Promise<PlanFull> {
  const db = await getDb();
  const plan = await readablePlan(planId, t);
  const ts = await db.select().from(planTopics).where(eq(planTopics.planId, plan.id)).orderBy(asc(planTopics.position));
  const ls = await db.select().from(planLessons).where(eq(planLessons.planId, plan.id)).orderBy(asc(planLessons.position));
  const [owner] = await db.select({ n: teachers.displayName }).from(teachers).where(eq(teachers.id, plan.ownerTeacherId)).limit(1);
  return {
    plan: { ...plan, ownerName: owner?.n },
    canEdit: canEditPlan(plan, t),
    topics: ts.map((tp) => ({
      id: tp.id,
      name: tp.name,
      subtitle: tp.subtitle,
      lessons: ls
        .filter((l) => l.topicId === tp.id)
        .map((l) => ({ id: l.id, title: l.title, goals: l.goals, background: l.background, kind: l.kind, hours: l.hours })),
    })),
  };
}

// ---- יצירה והעתקה ----

export type PlanInput = {
  title: string;
  description?: string;
  subject?: string | null;
  grade?: string | null;
  sector?: string | null;
  textbook?: string | null;
  sourceUrl?: string | null;
  topics: Array<{
    name: string;
    subtitle?: string;
    lessons: Array<{ title: string; goals?: string; background?: string; kind?: string; hours?: string | null }>;
  }>;
};

// כותבת פריסה שלמה (נושאים ושיעורים) בטרנזקציה אחת. משמשת לייבוא, להעתקה ולהעברה מהספרייה הישנה.
export async function writePlan(
  meta: { scope: "catalog" | "personal"; ownerTeacherId: number; status?: string; groupId?: number; sourcePlanId?: number },
  input: PlanInput,
): Promise<number> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [plan] = await tx
      .insert(plans)
      .values({
        scope: meta.scope,
        status: meta.status ?? "published",
        ownerTeacherId: meta.ownerTeacherId,
        groupId: meta.groupId ?? null,
        sourcePlanId: meta.sourcePlanId ?? null,
        title: clip(input.title, 120) || "פריסה שנתית",
        description: clip(input.description, 600),
        subject: opt(input.subject, 60),
        grade: opt(input.grade, 30),
        sector: opt(input.sector, 40),
        textbook: opt(input.textbook, 120),
        sourceUrl: opt(input.sourceUrl, 300),
      })
      .returning();
    let lessonPos = 0;
    for (let i = 0; i < input.topics.length; i++) {
      const tp = input.topics[i];
      const [topic] = await tx.insert(planTopics).values({ planId: plan.id, position: i + 1, name: clip(tp.name, 80) || `נושא ${i + 1}`, subtitle: clip(tp.subtitle, 300) }).returning();
      for (const l of tp.lessons) {
        await tx.insert(planLessons).values({
          planId: plan.id,
          topicId: topic.id,
          position: ++lessonPos,
          title: clip(l.title, 200) || "שיעור",
          goals: (l.goals ?? "").trim(),
          background: (l.background ?? "").trim(),
          kind: l.kind === "extension" ? "extension" : "core",
          hours: opt(l.hours, 20),
        });
      }
    }
    return plan.id;
  });
}

async function readOut(planId: number): Promise<PlanInput> {
  const db = await getDb();
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
  const ts = await db.select().from(planTopics).where(eq(planTopics.planId, planId)).orderBy(asc(planTopics.position));
  const ls = await db.select().from(planLessons).where(eq(planLessons.planId, planId)).orderBy(asc(planLessons.position));
  return {
    title: plan.title,
    description: plan.description,
    subject: plan.subject,
    grade: plan.grade,
    sector: plan.sector,
    textbook: plan.textbook,
    sourceUrl: plan.sourceUrl,
    topics: ts.map((tp) => ({ name: tp.name, subtitle: tp.subtitle, lessons: ls.filter((l) => l.topicId === tp.id) })),
  };
}

// בחירת פריסה מהקטלוג לקבוצה: נוצר העתק אישי לעריכה. אם כבר יש לקבוצה טיוטה שלא הופעלה — צריך replace.
export async function adoptPlan(catalogPlanId: number, groupId: number, t: Teacher, opts: { replace?: boolean } = {}) {
  const db = await getDb();
  await ownedGroup(groupId, t.id);
  const src = await readablePlan(catalogPlanId, t);
  if (src.scope !== "catalog") throw new HttpError(400, "אפשר לבחור רק פריסה מהקטלוג");

  const unactivated = (await db.select().from(plans).where(and(eq(plans.scope, "personal"), eq(plans.groupId, groupId)))).filter((p) => !p.activatedAt);
  if (unactivated.length && !opts.replace) {
    throw new HttpError(409, `לקבוצה כבר יש פריסה בעריכה: ${unactivated[0].title}`);
  }
  if (unactivated.length) await db.delete(plans).where(inArray(plans.id, unactivated.map((p) => p.id)));

  const id = await writePlan({ scope: "personal", ownerTeacherId: t.id, groupId, sourcePlanId: src.id }, await readOut(src.id));
  return { planId: id };
}

export async function personalPlanOfGroup(groupId: number, t: Teacher) {
  const db = await getDb();
  await ownedGroup(groupId, t.id);
  const rows = await db
    .select()
    .from(plans)
    .where(and(eq(plans.scope, "personal"), eq(plans.groupId, groupId)))
    .orderBy(desc(plans.createdAt));
  return rows.map((p) => ({ id: p.id, title: p.title, activatedAt: p.activatedAt }));
}

// ---- עריכה ----

export type PlanMetaPatch = Partial<{
  title: string;
  description: string;
  subject: string | null;
  grade: string | null;
  sector: string | null;
  textbook: string | null;
  status: "draft" | "published";
}>;

export async function updatePlanMeta(planId: number, t: Teacher, patch: PlanMetaPatch) {
  const db = await getDb();
  const plan = await editablePlan(planId, t);
  const set: Partial<typeof plans.$inferInsert> = { updatedAt: new Date() };
  if (patch.title !== undefined) {
    const title = clip(patch.title, 120);
    if (!title) throw new HttpError(400, "חסר שם לפריסה");
    set.title = title;
  }
  if (patch.description !== undefined) set.description = clip(patch.description, 600);
  if (patch.subject !== undefined) set.subject = opt(patch.subject, 60);
  if (patch.grade !== undefined) set.grade = opt(patch.grade, 30);
  if (patch.sector !== undefined) set.sector = opt(patch.sector, 40);
  if (patch.textbook !== undefined) set.textbook = opt(patch.textbook, 120);
  if (patch.status !== undefined && plan.scope === "catalog") set.status = patch.status;
  await db.update(plans).set(set).where(eq(plans.id, plan.id));
}

export async function deletePlan(planId: number, t: Teacher) {
  const db = await getDb();
  const plan = await readablePlan(planId, t);
  const allowed = plan.scope === "personal" ? plan.ownerTeacherId === t.id && !plan.activatedAt : isPlanEditor(t);
  if (!allowed) throw new HttpError(403, "אין הרשאה למחוק את הפריסה");
  await db.delete(plans).where(eq(plans.id, plan.id));
}

// סידור מחדש של כל המבנה בבת אחת: סדר הנושאים, ואילו שיעורים בכל נושא ובאיזה סדר. שיעור שלא מופיע נמחק.
export async function setStructure(planId: number, t: Teacher, structure: Array<{ topicId: number; lessonIds: number[] }>) {
  const db = await getDb();
  const plan = await editablePlan(planId, t);
  const ts = await db.select({ id: planTopics.id }).from(planTopics).where(eq(planTopics.planId, plan.id));
  const ls = await db.select({ id: planLessons.id }).from(planLessons).where(eq(planLessons.planId, plan.id));
  const topicIds = new Set(ts.map((x) => x.id));
  const lessonIds = new Set(ls.map((x) => x.id));
  const seen = new Set<number>();
  for (const s of structure) {
    if (!topicIds.has(s.topicId)) throw new HttpError(400, "נושא לא שייך לפריסה");
    for (const id of s.lessonIds) {
      if (!lessonIds.has(id) || seen.has(id)) throw new HttpError(400, "שיעור לא תקין במבנה");
      seen.add(id);
    }
  }
  const keepTopics = new Set(structure.map((s) => s.topicId));
  await db.transaction(async (tx) => {
    let lp = 0;
    for (let i = 0; i < structure.length; i++) {
      await tx.update(planTopics).set({ position: i + 1 }).where(eq(planTopics.id, structure[i].topicId));
      for (const lid of structure[i].lessonIds) {
        await tx.update(planLessons).set({ topicId: structure[i].topicId, position: ++lp }).where(eq(planLessons.id, lid));
      }
    }
    const dropLessons = [...lessonIds].filter((id) => !seen.has(id));
    if (dropLessons.length) await tx.delete(planLessons).where(inArray(planLessons.id, dropLessons));
    const dropTopics = [...topicIds].filter((id) => !keepTopics.has(id));
    if (dropTopics.length) await tx.delete(planTopics).where(inArray(planTopics.id, dropTopics));
  });
  await touch(plan.id);
}

export async function addTopic(planId: number, t: Teacher, name: string) {
  const db = await getDb();
  const plan = await editablePlan(planId, t);
  const [{ top }] = await db.select({ top: max(planTopics.position) }).from(planTopics).where(eq(planTopics.planId, plan.id));
  const [row] = await db
    .insert(planTopics)
    .values({ planId: plan.id, position: (top ?? 0) + 1, name: clip(name, 80) || "נושא חדש" })
    .returning();
  await touch(plan.id);
  return { id: row.id };
}

export async function renameTopic(topicId: number, t: Teacher, name: string, subtitle?: string) {
  const db = await getDb();
  const [tp] = await db.select().from(planTopics).where(eq(planTopics.id, topicId)).limit(1);
  if (!tp) throw new HttpError(404, "הנושא לא נמצא");
  await editablePlan(tp.planId, t);
  const clean = clip(name, 80);
  if (!clean) throw new HttpError(400, "חסר שם נושא");
  await db.update(planTopics).set(subtitle === undefined ? { name: clean } : { name: clean, subtitle: clip(subtitle, 300) }).where(eq(planTopics.id, topicId));
  await touch(tp.planId);
}

export async function addLesson(topicId: number, t: Teacher, title: string) {
  const db = await getDb();
  const [tp] = await db.select().from(planTopics).where(eq(planTopics.id, topicId)).limit(1);
  if (!tp) throw new HttpError(404, "הנושא לא נמצא");
  await editablePlan(tp.planId, t);
  const [{ top }] = await db.select({ top: max(planLessons.position) }).from(planLessons).where(eq(planLessons.planId, tp.planId));
  // הסדר הגלובלי: השיעור החדש בסוף הנושא — מזיזים את מה שאחריו כדי לשמור על רצף.
  const inTopic = await db.select({ id: planLessons.id, position: planLessons.position }).from(planLessons).where(eq(planLessons.topicId, topicId));
  const after = inTopic.length ? Math.max(...inTopic.map((l) => l.position)) : null;
  let position = (top ?? 0) + 1;
  if (after !== null && after < (top ?? 0)) {
    position = after + 1;
    const later = await db.select({ id: planLessons.id, position: planLessons.position }).from(planLessons).where(eq(planLessons.planId, tp.planId));
    for (const l of later.filter((x) => x.position > after)) await db.update(planLessons).set({ position: l.position + 1 }).where(eq(planLessons.id, l.id));
  }
  const [row] = await db
    .insert(planLessons)
    .values({ planId: tp.planId, topicId, position, title: clip(title, 200) || "שיעור חדש" })
    .returning();
  await touch(tp.planId);
  return { id: row.id };
}

export type LessonPatch = Partial<{ title: string; goals: string; background: string; kind: "core" | "extension"; hours: string | null }>;

export async function updateLesson(lessonId: number, t: Teacher, patch: LessonPatch) {
  const db = await getDb();
  const [l] = await db.select().from(planLessons).where(eq(planLessons.id, lessonId)).limit(1);
  if (!l) throw new HttpError(404, "השיעור לא נמצא");
  await editablePlan(l.planId, t);
  const set: Partial<typeof planLessons.$inferInsert> = {};
  if (patch.title !== undefined) {
    const title = clip(patch.title, 200);
    if (!title) throw new HttpError(400, "חסרה כותרת לשיעור");
    set.title = title;
  }
  if (patch.goals !== undefined) set.goals = patch.goals.trim().slice(0, 4000);
  if (patch.background !== undefined) set.background = patch.background.trim().slice(0, 20000);
  if (patch.kind !== undefined) set.kind = patch.kind;
  if (patch.hours !== undefined) set.hours = opt(patch.hours, 20);
  if (Object.keys(set).length) await db.update(planLessons).set(set).where(eq(planLessons.id, lessonId));
  await touch(l.planId);
}

// ---- הפעלה ברצף ----

// ההפעלה מלבישה את הפריסה האישית על הרצף של הקבוצה: נושאים, שיעורים (כותרת, יעדים, שעות, הרחבה)
// והחומר היבש כפריט "רקע". ברצף חדש וריק היא מחליפה אותו; אחרת היא נוספת בסוף.
export async function activatePlan(planId: number, t: Teacher) {
  const db = await getDb();
  const plan = await readablePlan(planId, t);
  if (plan.scope !== "personal" || !plan.groupId) throw new HttpError(400, "מפעילים רק פריסה אישית של קבוצה");
  if (plan.activatedAt) throw new HttpError(409, "הפריסה כבר הופעלה");
  await ownedGroup(plan.groupId, t.id);
  const [dst] = await db.select().from(sequences).where(eq(sequences.groupId, plan.groupId)).limit(1);
  if (!dst) throw new HttpError(404, "הרצף לא נמצא");

  const srcTopics = await db.select().from(planTopics).where(eq(planTopics.planId, plan.id)).orderBy(asc(planTopics.position));
  const srcLessons = await db.select().from(planLessons).where(eq(planLessons.planId, plan.id)).orderBy(asc(planLessons.position));
  if (srcLessons.length === 0) throw new HttpError(400, "הפריסה ריקה משיעורים");

  const dstTopics = await db.select({ id: topics.id }).from(topics).where(eq(topics.sequenceId, dst.id));
  const dstLessons = await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.sequenceId, dst.id));
  const [{ used }] = dstLessons.length
    ? await db.select({ used: count() }).from(lessonItems).where(inArray(lessonItems.lessonId, dstLessons.map((l) => l.id)))
    : [{ used: 0 }];
  const fresh = dstTopics.length <= 1 && dstLessons.length <= 1 && used === 0;

  return db.transaction(async (tx) => {
    if (fresh) {
      if (dstLessons.length) await tx.delete(lessons).where(eq(lessons.sequenceId, dst.id));
      if (dstTopics.length) {
        await tx.update(sequences).set({ currentTopicId: null }).where(eq(sequences.id, dst.id));
        await tx.delete(topics).where(eq(topics.sequenceId, dst.id));
      }
      await tx.update(sequences).set({ paceAnchorLessonId: null, paceAnchorWeek: null }).where(eq(sequences.id, dst.id));
    }
    const [{ topTopic }] = await tx.select({ topTopic: max(topics.position) }).from(topics).where(eq(topics.sequenceId, dst.id));
    const [{ topLesson }] = await tx.select({ topLesson: max(lessons.position) }).from(lessons).where(eq(lessons.sequenceId, dst.id));
    const existingTopics = fresh ? 0 : dstTopics.length;

    const topicMap = new Map<number, number>();
    for (let i = 0; i < srcTopics.length; i++) {
      const [row] = await tx
        .insert(topics)
        .values({
          sequenceId: dst.id,
          position: (topTopic ?? 0) + i + 1,
          name: srcTopics[i].name,
          color: TOPIC_COLORS[(existingTopics + i) % TOPIC_COLORS.length],
        })
        .returning();
      topicMap.set(srcTopics[i].id, row.id);
    }

    let n = 0;
    for (const l of srcLessons) {
      const topicId = topicMap.get(l.topicId);
      if (!topicId) continue;
      const [row] = await tx
        .insert(lessons)
        .values({ sequenceId: dst.id, topicId, position: (topLesson ?? 0) + ++n, title: l.title, goals: l.goals, kind: l.kind, hours: l.hours })
        .returning();
      if (l.background.trim()) {
        const [item] = await tx
          .insert(items)
          .values({ teacherId: t.id, url: newNoteUrl(), title: "רקע מהפריסה", kind: "note", meta: { text: l.background } })
          .returning();
        await tx.insert(lessonItems).values({ lessonId: row.id, itemId: item.id, position: 1, phase: "רקע" });
      }
    }
    const first = srcTopics.length ? topicMap.get(srcTopics[0].id) : undefined;
    if (first) await tx.update(sequences).set({ currentTopicId: first }).where(eq(sequences.id, dst.id));
    await tx.update(plans).set({ activatedAt: new Date(), updatedAt: new Date() }).where(eq(plans.id, plan.id));
    return { groupId: plan.groupId, topics: srcTopics.length, lessons: n, replaced: fresh };
  });
}

// ---- העברה מהספרייה הישנה (רצפים שסומנו visibility=template) לקטלוג ----

export async function migrateOldTemplates() {
  const db = await getDb();
  const rows = await db
    .select({ group: tables.groups, sequence: sequences })
    .from(sequences)
    .innerJoin(tables.groups, eq(tables.groups.id, sequences.groupId))
    .where(eq(sequences.visibility, "template"));
  const done: Array<{ from: number; plan: number; title: string }> = [];
  for (const r of rows) {
    const [dup] = await db
      .select({ id: plans.id })
      .from(plans)
      .where(and(eq(plans.scope, "catalog"), eq(plans.title, r.group.name)))
      .limit(1);
    if (dup) continue;
    const ts = await db.select().from(topics).where(eq(topics.sequenceId, r.sequence.id)).orderBy(asc(topics.position));
    const ls = await db.select().from(lessons).where(eq(lessons.sequenceId, r.sequence.id)).orderBy(asc(lessons.position));
    const notes = ls.length
      ? await db
          .select({ lessonId: lessonItems.lessonId, title: items.title, meta: items.meta })
          .from(lessonItems)
          .innerJoin(items, eq(items.id, lessonItems.itemId))
          .where(and(inArray(lessonItems.lessonId, ls.map((l) => l.id)), eq(items.kind, "note")))
          .orderBy(asc(lessonItems.position))
      : [];
    const id = await writePlan(
      { scope: "catalog", ownerTeacherId: r.group.teacherId },
      {
        title: r.group.name,
        subject: r.group.subjectName,
        grade: r.group.className,
        topics: ts.map((tp) => ({
          name: tp.name,
          lessons: ls
            .filter((l) => l.topicId === tp.id)
            .map((l) => ({
              title: l.title,
              goals: l.goals,
              kind: l.kind,
              hours: l.hours,
              background: notes.filter((n) => n.lessonId === l.id).map((n) => String(n.meta?.text ?? "")).join("\n\n"),
            })),
        })),
      },
    );
    done.push({ from: r.group.id, plan: id, title: r.group.name });
  }
  return done;
}

// החלפת כל התוכן (נושאים ושיעורים) בבת אחת: משמש לביטול (undo) ולחזרה למצב קודם. המזהים מתחלפים.
export async function replaceContent(planId: number, t: Teacher, input: PlanInput["topics"]) {
  const db = await getDb();
  const plan = await editablePlan(planId, t);
  await db.transaction(async (tx) => {
    await tx.delete(planTopics).where(eq(planTopics.planId, plan.id));
    let lessonPos = 0;
    for (let i = 0; i < input.length; i++) {
      const [topic] = await tx.insert(planTopics).values({ planId: plan.id, position: i + 1, name: clip(input[i].name, 80) || `נושא ${i + 1}`, subtitle: clip(input[i].subtitle, 300) }).returning();
      for (const l of input[i].lessons) {
        await tx.insert(planLessons).values({
          planId: plan.id,
          topicId: topic.id,
          position: ++lessonPos,
          title: clip(l.title, 200) || "שיעור",
          goals: (l.goals ?? "").trim().slice(0, 4000),
          background: (l.background ?? "").trim().slice(0, 20000),
          kind: l.kind === "extension" ? "extension" : "core",
          hours: opt(l.hours, 20),
        });
      }
    }
    await tx.update(plans).set({ updatedAt: new Date() }).where(eq(plans.id, plan.id));
  });
}

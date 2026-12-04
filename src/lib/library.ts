import { and, asc, count, eq, inArray, isNull, max } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { ownedGroup, TOPIC_COLORS } from "./board";
import { newNoteUrl } from "./plan-import";
import { HttpError } from "./session";

const { groups, sequences, topics, lessons, items, lessonItems, teachers } = tables;

export type TemplateSummary = {
  groupId: number;
  name: string;
  className: string | null;
  subjectName: string | null;
  teacherName: string;
  topics: number;
  lessons: number;
};

// ספריית הפריסות: רצפים שעורכת סימנה כ"פריסה לספרייה".
export async function listTemplates(): Promise<TemplateSummary[]> {
  const db = await getDb();
  const rows = await db
    .select({ group: groups, sequence: sequences, teacherName: teachers.displayName })
    .from(sequences)
    .innerJoin(groups, eq(groups.id, sequences.groupId))
    .innerJoin(teachers, eq(teachers.id, groups.teacherId))
    .where(and(eq(sequences.visibility, "template"), eq(teachers.blocked, false), isNull(groups.archivedAt)))
    .orderBy(asc(groups.className), asc(groups.name));
  if (rows.length === 0) return [];
  const seqIds = rows.map((r) => r.sequence.id);
  const lessonCounts = await db
    .select({ seq: lessons.sequenceId, n: count() })
    .from(lessons)
    .where(inArray(lessons.sequenceId, seqIds))
    .groupBy(lessons.sequenceId);
  const topicCounts = await db
    .select({ seq: topics.sequenceId, n: count() })
    .from(topics)
    .where(inArray(topics.sequenceId, seqIds))
    .groupBy(topics.sequenceId);
  const ln = new Map(lessonCounts.map((r) => [r.seq, r.n]));
  const tn = new Map(topicCounts.map((r) => [r.seq, r.n]));
  return rows.map((r) => ({
    groupId: r.group.id,
    name: r.group.name,
    className: r.group.className,
    subjectName: r.group.subjectName,
    teacherName: r.teacherName,
    topics: tn.get(r.sequence.id) ?? 0,
    lessons: ln.get(r.sequence.id) ?? 0,
  }));
}

async function templateSequence(templateGroupId: number) {
  const db = await getDb();
  const [row] = await db
    .select({ sequence: sequences, group: groups })
    .from(sequences)
    .innerJoin(groups, eq(groups.id, sequences.groupId))
    .where(and(eq(sequences.groupId, templateGroupId), eq(sequences.visibility, "template")))
    .limit(1);
  if (!row) throw new HttpError(404, "הפריסה לא נמצאה בספרייה");
  return row;
}

// תצוגה מקדימה: נושאים ושמות השיעורים, בלי תוכן.
export async function templatePreview(templateGroupId: number) {
  const db = await getDb();
  const { sequence, group } = await templateSequence(templateGroupId);
  const ts = await db.select().from(topics).where(eq(topics.sequenceId, sequence.id)).orderBy(asc(topics.position));
  const ls = await db.select().from(lessons).where(eq(lessons.sequenceId, sequence.id)).orderBy(asc(lessons.position));
  return {
    groupId: group.id,
    name: group.name,
    className: group.className,
    topics: ts.map((t) => ({
      name: t.name,
      lessons: ls.filter((l) => l.topicId === t.id).map((l) => ({ title: l.title, kind: l.kind, hours: l.hours })),
    })),
  };
}

// החלת פריסה על קבוצה של המורה: העתקה נפרדת ונקייה, רק נושאים, שיעורים (כותרת, יעדים, הרחבה, שעות)
// ופריטי "רקע" מהפריסה כפריטים חדשים של המורה. מדיה שהעורכת הוסיפה לא מועתקת, והקשר למקור לא נשמר.
// קבוצה חדשה (נושא אחד ושיעור אחד ריקים) מוחלפת; אחרת הפריסה מתווספת בסוף.
export async function applyTemplate(templateGroupId: number, targetGroupId: number, teacherId: number) {
  const db = await getDb();
  const target = await ownedGroup(targetGroupId, teacherId);
  if (target.id === templateGroupId) throw new HttpError(400, "אי אפשר להחיל פריסה על עצמה");
  const { sequence: src } = await templateSequence(templateGroupId);
  const [dst] = await db.select().from(sequences).where(eq(sequences.groupId, target.id)).limit(1);
  if (!dst) throw new HttpError(404, "הרצף לא נמצא");

  const srcTopics = await db.select().from(topics).where(eq(topics.sequenceId, src.id)).orderBy(asc(topics.position));
  const srcLessons = await db.select().from(lessons).where(eq(lessons.sequenceId, src.id)).orderBy(asc(lessons.position));
  const notes = srcLessons.length
    ? await db
        .select({ lessonId: lessonItems.lessonId, position: lessonItems.position, title: items.title, meta: items.meta })
        .from(lessonItems)
        .innerJoin(items, eq(items.id, lessonItems.itemId))
        .where(and(inArray(lessonItems.lessonId, srcLessons.map((l) => l.id)), eq(items.kind, "note")))
        .orderBy(asc(lessonItems.position))
    : [];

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
      const t = srcTopics[i];
      const [row] = await tx
        .insert(topics)
        .values({
          sequenceId: dst.id,
          position: (topTopic ?? 0) + i + 1,
          name: t.name,
          color: TOPIC_COLORS[(existingTopics + i) % TOPIC_COLORS.length],
        })
        .returning();
      topicMap.set(t.id, row.id);
    }

    let lessonCount = 0;
    for (const l of srcLessons) {
      const topicId = l.topicId ? topicMap.get(l.topicId) : undefined;
      if (!topicId) continue;
      const [row] = await tx
        .insert(lessons)
        .values({
          sequenceId: dst.id,
          topicId,
          position: (topLesson ?? 0) + ++lessonCount,
          title: l.title,
          goals: l.goals,
          kind: l.kind,
          hours: l.hours,
        })
        .returning();
      for (const n of notes.filter((x) => x.lessonId === l.id)) {
        const [item] = await tx
          .insert(items)
          .values({ teacherId, url: newNoteUrl(), title: n.title, kind: "note", meta: { text: String(n.meta?.text ?? "") } })
          .returning();
        await tx.insert(lessonItems).values({ lessonId: row.id, itemId: item.id, position: n.position, phase: "רקע" });
      }
    }

    const firstTopic = srcTopics.length ? topicMap.get(srcTopics[0].id) : undefined;
    if (firstTopic) await tx.update(sequences).set({ currentTopicId: firstTopic }).where(eq(sequences.id, dst.id));
    return { topics: srcTopics.length, lessons: lessonCount, replaced: fresh };
  });
}

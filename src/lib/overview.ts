import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { buildOverview, type Overview } from "./insights";
import { HttpError } from "./session";

const { groups, sequences, topics, lessons, lessonItems, items, memberships, submissions, activityAttempts } = tables;

// סיכום כל הפעילות של תלמידי הקבוצה, למסך "סיכום ותובנות" של המורה. רק שיעורים שנפתחו לתלמידים,
// ורק פריטים שנמדדים: מטלות הגשה ופעילויות HTML.
export async function groupOverview(groupId: number, teacherId: number): Promise<Overview & { group: { id: number; name: string } }> {
  const db = await getDb();
  const [group] = await db.select().from(groups).where(and(eq(groups.id, groupId), eq(groups.teacherId, teacherId))).limit(1);
  if (!group) throw new HttpError(404, "הקבוצה לא נמצאה");
  const [sequence] = await db.select().from(sequences).where(eq(sequences.groupId, groupId)).limit(1);
  const empty = { topics: [], lessons: [], items: [], members: [], subs: [], attempts: [] };
  if (!sequence) return { ...buildOverview(empty), group: { id: group.id, name: group.name } };

  const topicRows = await db.select().from(topics).where(eq(topics.sequenceId, sequence.id)).orderBy(asc(topics.position));
  const allLessons = await db.select().from(lessons).where(eq(lessons.sequenceId, sequence.id)).orderBy(asc(lessons.position), asc(lessons.id));
  // מספור השיעור בתוך הנושא, כמו אצל התלמיד ואצל המורה.
  const numberOf = new Map<number, number>();
  const perTopic = new Map<number | null, number>();
  for (const l of allLessons) {
    const n = (perTopic.get(l.topicId) ?? 0) + 1;
    perTopic.set(l.topicId, n);
    numberOf.set(l.id, n);
  }
  const topicOrder = new Map(topicRows.map((t, i) => [t.id as number | null, i]));
  const open = allLessons
    .filter((l) => l.openedAt)
    .sort((a, b) => (topicOrder.get(a.topicId) ?? 999) - (topicOrder.get(b.topicId) ?? 999) || (numberOf.get(a.id) ?? 0) - (numberOf.get(b.id) ?? 0));
  const lessonIds = open.map((l) => l.id);

  const itemRows = lessonIds.length
    ? await db
        .select({ li: lessonItems, item: items })
        .from(lessonItems)
        .innerJoin(items, eq(items.id, lessonItems.itemId))
        .where(inArray(lessonItems.lessonId, lessonIds))
        .orderBy(asc(lessonItems.position))
    : [];
  const tracked = itemRows.filter((r) => r.li.phase !== "רקע" && (r.li.isAssignment || r.item.kind === "html"));
  const trackedIds = tracked.map((r) => r.li.id);
  const members = await db.select({ id: memberships.id, nickname: memberships.nickname }).from(memberships).where(eq(memberships.groupId, groupId)).orderBy(asc(memberships.nickname));
  const memberIds = members.map((m) => m.id);

  const subRows = memberIds.length && trackedIds.length
    ? await db.select().from(submissions).where(and(inArray(submissions.membershipId, memberIds), inArray(submissions.lessonItemId, trackedIds)))
    : [];
  const attemptRows = memberIds.length && trackedIds.length
    ? await db.select().from(activityAttempts).where(and(inArray(activityAttempts.membershipId, memberIds), inArray(activityAttempts.lessonItemId, trackedIds)))
    : [];

  // סדר הפריטים: לפי סדר השיעורים ואז מיקום בשיעור.
  const lessonRank = new Map(open.map((l, i) => [l.id, i]));
  tracked.sort((a, b) => (lessonRank.get(a.li.lessonId) ?? 0) - (lessonRank.get(b.li.lessonId) ?? 0) || a.li.position - b.li.position);

  const overview = buildOverview({
    topics: topicRows.map((t) => ({ id: t.id, name: t.name, color: t.color })),
    lessons: open.map((l) => ({ id: l.id, number: numberOf.get(l.id) ?? 0, title: l.title, topicId: l.topicId })),
    items: tracked.map((r) => ({ id: r.li.id, lessonId: r.li.lessonId, title: r.item.title, kind: r.item.kind, isAssignment: r.li.isAssignment, url: r.item.url })),
    members,
    subs: subRows.map((s) => ({ membershipId: s.membershipId, lessonItemId: s.lessonItemId, needsHelp: s.needsHelp && !s.helpResolvedAt })),
    attempts: attemptRows
      // ניסיון נחשב רק אם היה בו משהו: עבודה של כמה שניות, תשובה או סיום.
      .filter((a) => a.activeSeconds >= 5 || a.answers.length > 0 || a.finished)
      .map((a) => ({ membershipId: a.membershipId, lessonItemId: a.lessonItemId, seconds: a.activeSeconds, answers: a.answers, progress: a.progress, finished: a.finished, score: a.score, maxScore: a.maxScore })),
  });
  return { ...overview, group: { id: group.id, name: group.name } };
}


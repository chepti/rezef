// הקצב של רצף מול מסד הנתונים: שבוע לכל שיעור, "אנחנו כאן", וחשיפה אוטומטית לתלמידים.
import { and, eq, isNull } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { anchorHere, anchorPause, anchorShift, autoRevealed, calendarOfGroup, lessonOfWeek, lessonWeeks, teachingWeekIndex, teachingWeeks, weekOf, type PaceAnchor, type PaceLesson } from "./pacing";
import { parseIso, todayIso } from "./school-calendar";
import { HttpError } from "./session";

const { groups, sequences, topics, lessons } = tables;

export async function loadPace(sequenceId: number, today = todayIso()) {
  const db = await getDb();
  const [row] = await db
    .select({ sequence: sequences, group: groups })
    .from(sequences)
    .innerJoin(groups, eq(groups.id, sequences.groupId))
    .where(eq(sequences.id, sequenceId))
    .limit(1);
  if (!row) throw new HttpError(404, "הרצף לא נמצא");
  const topicRows = await db.select({ id: topics.id, position: topics.position }).from(topics).where(eq(topics.sequenceId, sequenceId));
  const topicPos = new Map(topicRows.map((t) => [t.id, t.position]));
  const lessonRows = await db.select().from(lessons).where(eq(lessons.sequenceId, sequenceId));
  const paceLessons: PaceLesson[] = lessonRows.map((l) => ({
    id: l.id,
    topicPosition: l.topicId != null ? (topicPos.get(l.topicId) ?? 0) : 0,
    position: l.position,
    skipped: l.skipped,
  }));
  const cal = calendarOfGroup(row.group.schoolYear);
  const weeks = teachingWeeks(cal);
  const anchor: PaceAnchor = { lessonId: row.sequence.paceAnchorLessonId, week: row.sequence.paceAnchorWeek };
  const weekMap = lessonWeeks(paceLessons, weeks, anchor);
  const thisWeek = weeks[Math.min(teachingWeekIndex(weeks, today), Math.max(weeks.length - 1, 0))] ?? weekOf(today);
  const hereLessonId = lessonOfWeek(paceLessons, weekMap, weekOf(today));
  return { sequence: row.sequence, group: row.group, lessonRows, paceLessons, weeks, anchor, weekMap, thisWeek, hereLessonId, today };
}

// פותח לתלמידים שיעורים שהגיע השבוע שלהם, כשהחשיפה האוטומטית דלוקה. מועד הפתיחה = יום ראשון של השבוע,
// כך שהסדר אצל התלמידים (החדש ראשון) נשמר. שיעור שהמורה הסתירה ידנית לא נפתח.
export async function syncAutoReveal(sequenceId: number) {
  const pace = await loadPace(sequenceId);
  const since = pace.sequence.autoRevealSince;
  if (!since) return pace;
  const db = await getDb();
  for (const l of pace.lessonRows) {
    if (l.openedAt || l.revealHold) continue;
    const week = pace.weekMap.get(l.id);
    if (!autoRevealed(week, since, pace.today)) continue;
    const at = new Date(parseIso(week!));
    await db.update(lessons).set({ openedAt: at }).where(and(eq(lessons.id, l.id), isNull(lessons.openedAt)));
    l.openedAt = at;
  }
  return pace;
}

export async function syncAutoRevealForGroup(groupId: number) {
  const db = await getDb();
  const [seq] = await db.select({ id: sequences.id }).from(sequences).where(eq(sequences.groupId, groupId)).limit(1);
  if (seq) await syncAutoReveal(seq.id);
}

async function saveAnchor(sequenceId: number, anchor: PaceAnchor | null) {
  if (!anchor) return;
  const db = await getDb();
  await db.update(sequences).set({ paceAnchorLessonId: anchor.lessonId, paceAnchorWeek: anchor.week }).where(eq(sequences.id, sequenceId));
}

export type PaceAction = { here?: number; pauseWeek?: boolean; autoReveal?: boolean; skipExtensions?: boolean; shift?: { lessonId: number; delta: -1 | 1; week: string } };

// פעולת קצב על רצף. הבעלות נבדקת לפני הקריאה (לפי הקבוצה).
export async function applyPace(sequenceId: number, action: PaceAction) {
  const db = await getDb();
  const pace = await loadPace(sequenceId);
  if (action.here !== undefined) {
    const lesson = pace.lessonRows.find((l) => l.id === action.here);
    if (!lesson) throw new HttpError(404, "השיעור לא נמצא");
    if (lesson.skipped) await db.update(lessons).set({ skipped: false }).where(eq(lessons.id, lesson.id));
    await saveAnchor(sequenceId, anchorHere(pace.weeks, lesson.id, pace.today));
  }
  if (action.pauseWeek) {
    const next = anchorPause(pace.paceLessons, pace.weeks, pace.anchor, pace.today);
    if (!next) throw new HttpError(400, "אין שיעור בשבוע הזה");
    await saveAnchor(sequenceId, next);
  }
  // כשהפריסה ארוכה מהשנה: דילוג על כל שיעורי ההרחבה שעוד לפנינו.
  if (action.skipExtensions) {
    const ahead = pace.lessonRows.filter((l) => l.kind === "extension" && !l.skipped && (pace.weekMap.get(l.id) ?? "") >= pace.thisWeek);
    for (const l of ahead) await db.update(lessons).set({ skipped: true }).where(eq(lessons.id, l.id));
  }
  if (action.shift) {
    await saveAnchor(sequenceId, anchorShift(pace.paceLessons, action.shift.lessonId, action.shift.delta, action.shift.week));
  }
  if (action.autoReveal !== undefined) {
    await db
      .update(sequences)
      .set({ autoRevealSince: action.autoReveal ? weekOf(pace.today) : null })
      .where(eq(sequences.id, sequenceId));
  }
  return syncAutoReveal(sequenceId);
}

export function paceSummary(pace: Awaited<ReturnType<typeof loadPace>>) {
  return {
    thisWeek: pace.thisWeek,
    hereLessonId: pace.hereLessonId,
    autoRevealSince: pace.sequence.autoRevealSince,
    teachingWeeks: pace.weeks.length,
    lastWeek: pace.weeks[pace.weeks.length - 1] ?? null,
  };
}

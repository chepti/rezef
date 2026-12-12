import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, tables } from "@/db";

const { groups, sequences, lessons, lessonItems, memberships, submissions } = tables;

export type GroupStat = {
  students: number;
  lessons: number;
  openLessons: number;
  assignments: number;
  submissions: number;
  submissions7: number;
  helpRequests: number;
  lastActivity: string | null;
};

export type GroupStats = {
  byGroup: Record<number, GroupStat>;
  totals: Omit<GroupStat, "lastActivity">;
};

const DAY = 24 * 60 * 60 * 1000;

function emptyStat(): GroupStat {
  return { students: 0, lessons: 0, openLessons: 0, assignments: 0, submissions: 0, submissions7: 0, helpRequests: 0, lastActivity: null };
}

// max() על עמודת זמן חוזר כתאריך או כמחרוזת, לפי הדרייבר.
function toIso(v: unknown): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function later(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

// נתוני הקבוצות של מורה אחת, בכמה שאילתות מקובצות (בלי שאילתה לכל קבוצה).
export async function groupStats(teacherId: number): Promise<GroupStats> {
  const db = await getDb();
  const since7 = new Date(Date.now() - 7 * DAY).toISOString();

  const own = await db.select({ id: groups.id, createdAt: groups.createdAt }).from(groups).where(and(eq(groups.teacherId, teacherId), sql`${groups.deletedAt} is null and ${groups.archivedAt} is null`));
  const byGroup: Record<number, GroupStat> = {};
  for (const g of own) {
    byGroup[g.id] = { ...emptyStat(), lastActivity: toIso(g.createdAt) };
  }
  const ids = own.map((g) => g.id);
  const totals = { students: 0, lessons: 0, openLessons: 0, assignments: 0, submissions: 0, submissions7: 0, helpRequests: 0 };
  if (!ids.length) return { byGroup, totals };

  const members = await db
    .select({ groupId: memberships.groupId, n: sql<number>`count(*)::int` })
    .from(memberships)
    .where(inArray(memberships.groupId, ids))
    .groupBy(memberships.groupId);

  const lessonRows = await db
    .select({
      groupId: sequences.groupId,
      n: sql<number>`count(${lessons.id})::int`,
      opened: sql<number>`count(${lessons.openedAt})::int`,
      lastOpened: sql<string | null>`max(${lessons.openedAt})`,
    })
    .from(sequences)
    .innerJoin(lessons, eq(lessons.sequenceId, sequences.id))
    .where(inArray(sequences.groupId, ids))
    .groupBy(sequences.groupId);

  const assignmentRows = await db
    .select({ groupId: sequences.groupId, n: sql<number>`count(${lessonItems.id})::int` })
    .from(sequences)
    .innerJoin(lessons, eq(lessons.sequenceId, sequences.id))
    .innerJoin(lessonItems, eq(lessonItems.lessonId, lessons.id))
    .where(sql`${inArray(sequences.groupId, ids)} and ${lessonItems.isAssignment} = true`)
    .groupBy(sequences.groupId);

  const submissionRows = await db
    .select({
      groupId: memberships.groupId,
      n: sql<number>`count(${submissions.id})::int`,
      recent: sql<number>`(count(*) filter (where ${submissions.updatedAt} >= ${since7}::timestamp))::int`,
      help: sql<number>`(count(*) filter (where ${submissions.needsHelp} = true and ${submissions.helpResolvedAt} is null))::int`,
      last: sql<string | null>`max(${submissions.updatedAt})`,
    })
    .from(memberships)
    .innerJoin(submissions, eq(submissions.membershipId, memberships.id))
    .where(inArray(memberships.groupId, ids))
    .groupBy(memberships.groupId);

  for (const r of members) byGroup[r.groupId].students = r.n;
  for (const r of lessonRows) {
    const s = byGroup[r.groupId];
    s.lessons = r.n;
    s.openLessons = r.opened;
    s.lastActivity = later(s.lastActivity, toIso(r.lastOpened));
  }
  for (const r of assignmentRows) byGroup[r.groupId].assignments = r.n;
  for (const r of submissionRows) {
    const s = byGroup[r.groupId];
    s.submissions = r.n;
    s.submissions7 = r.recent;
    s.helpRequests = r.help;
    s.lastActivity = later(s.lastActivity, toIso(r.last));
  }

  for (const s of Object.values(byGroup)) {
    totals.students += s.students;
    totals.lessons += s.lessons;
    totals.openLessons += s.openLessons;
    totals.assignments += s.assignments;
    totals.submissions += s.submissions;
    totals.submissions7 += s.submissions7;
    totals.helpRequests += s.helpRequests;
  }
  return { byGroup, totals };
}

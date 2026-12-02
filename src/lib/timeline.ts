import { and, asc, eq } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { groupContext } from "./board";
import { HttpError } from "./session";

const { timelineEvents, groups } = tables;

export const EVENT_KINDS = ["exam", "cancel", "other"] as const;

export async function listEvents(groupId: number, teacherId: number) {
  const ctx = await groupContext(groupId, teacherId);
  const db = await getDb();
  return db.select().from(timelineEvents).where(eq(timelineEvents.groupId, ctx.id)).orderBy(asc(timelineEvents.date), asc(timelineEvents.id));
}

export async function addEvent(groupId: number, teacherId: number, input: { date: string; kind: (typeof EVENT_KINDS)[number]; title: string }) {
  const ctx = await groupContext(groupId, teacherId);
  const db = await getDb();
  const [row] = await db.insert(timelineEvents).values({ groupId: ctx.id, date: input.date, kind: input.kind, title: input.title.trim() }).returning();
  return row;
}

export async function deleteEvent(eventId: number, teacherId: number) {
  const db = await getDb();
  const [row] = await db
    .select({ id: timelineEvents.id })
    .from(timelineEvents)
    .innerJoin(groups, eq(groups.id, timelineEvents.groupId))
    .where(and(eq(timelineEvents.id, eventId), eq(groups.teacherId, teacherId)))
    .limit(1);
  if (!row) throw new HttpError(404, "האירוע לא נמצא");
  await db.delete(timelineEvents).where(eq(timelineEvents.id, eventId));
}

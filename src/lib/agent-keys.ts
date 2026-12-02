import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { HttpError } from "./session";

const { agentKeys, teachers } = tables;

export const KEY_PREFIX = "rzf_";

const hash = (raw: string) => createHash("sha256").update(raw).digest("hex");

// מפתח חדש. המפתח המלא מוחזר פעם אחת בלבד; במסד נשמר גיבוב.
export async function createAgentKey(teacherId: number, label: string) {
  const db = await getDb();
  const active = await db.select({ id: agentKeys.id }).from(agentKeys).where(and(eq(agentKeys.teacherId, teacherId), isNull(agentKeys.revokedAt)));
  if (active.length >= 10) throw new HttpError(400, "יש כבר 10 מפתחות פעילים. אפשר לבטל מפתח ישן");
  const key = KEY_PREFIX + randomBytes(24).toString("hex");
  const [row] = await db
    .insert(agentKeys)
    .values({ teacherId, label: label.trim().slice(0, 60), keyHash: hash(key), prefix: key.slice(0, 10) })
    .returning({ id: agentKeys.id, label: agentKeys.label, prefix: agentKeys.prefix, createdAt: agentKeys.createdAt });
  return { ...row, key };
}

export async function listAgentKeys(teacherId: number) {
  const db = await getDb();
  return db
    .select({ id: agentKeys.id, label: agentKeys.label, prefix: agentKeys.prefix, lastUsedAt: agentKeys.lastUsedAt, createdAt: agentKeys.createdAt })
    .from(agentKeys)
    .where(and(eq(agentKeys.teacherId, teacherId), isNull(agentKeys.revokedAt)))
    .orderBy(desc(agentKeys.createdAt));
}

export async function revokeAgentKey(teacherId: number, id: number) {
  const db = await getDb();
  const res = await db
    .update(agentKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(agentKeys.id, id), eq(agentKeys.teacherId, teacherId), isNull(agentKeys.revokedAt)))
    .returning({ id: agentKeys.id });
  if (res.length === 0) throw new HttpError(404, "המפתח לא נמצא");
}

// המורה שהמפתח שייך לו, או null. מעדכן "שימוש אחרון" לכל היותר פעם בדקה.
export async function teacherForKey(raw: string) {
  if (!raw.startsWith(KEY_PREFIX) || raw.length > 100) return null;
  const db = await getDb();
  const [row] = await db
    .select({ key: agentKeys, teacher: teachers })
    .from(agentKeys)
    .innerJoin(teachers, eq(teachers.id, agentKeys.teacherId))
    .where(and(eq(agentKeys.keyHash, hash(raw)), isNull(agentKeys.revokedAt)))
    .limit(1);
  if (!row) return null;
  if (row.teacher.blocked) throw new HttpError(403, "הגישה לחשבון הזה הושעתה. אפשר לפנות למנהלת המערכת");
  if (!row.key.lastUsedAt || Date.now() - row.key.lastUsedAt.getTime() > 60_000) {
    await db.update(agentKeys).set({ lastUsedAt: new Date() }).where(eq(agentKeys.id, row.key.id));
  }
  return row.teacher;
}

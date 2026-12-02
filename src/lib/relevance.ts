import { and, eq } from "drizzle-orm";
import { getDb, tables } from "@/db";

const { relevanceFlags, relevancePicks } = tables;

// כמה מורים אחרים צריכים לבחור פריט בהקשר דומה כדי שיעלה גם אצל מי שלא בחרה בו בעצמה.
export const PICK_PEER_THRESHOLD = 2;

// כמה מורים שונים צריכים לסמן פריט כ"לא קשור" לחיפוש דומה, כדי שיוסתר מכל המורים.
export const GLOBAL_FLAG_THRESHOLD = 3;

// שורש מילה גס: שלוש האותיות הראשונות. "קשר", "קשרים" ו"קשרי" נופלים לאותו שורש.
// מילים קצרות מדי (מילות יחס, "של", "על") לא נספרות.
export function stemsOf(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return [...new Set(words.map((w) => w.slice(0, 3)))].sort();
}

// שני הקשרים "דומים" אם הם זהים, או שכל שורשי הקצר מביניהם (לפחות שניים) מופיעים גם בשני.
// מילה אחת לא מספיקה: סימון תחת "קשר כימי" לא צריך להסתיר דברים תחת "כימיה" או תחת "קשר בין נוסחה לגרף".
function similar(a: string[], b: string[]): boolean {
  if (!a.length || !b.length) return false;
  const set = new Set(b);
  const shared = a.filter((s) => set.has(s)).length;
  if (shared === a.length && shared === b.length) return true;
  const smaller = Math.min(a.length, b.length);
  return smaller >= 2 && shared === smaller;
}

export async function flagUnrelated(teacherId: number, postId: number, context: string) {
  const stems = stemsOf(context);
  if (!stems.length) return;
  const db = await getDb();
  await db
    .insert(relevanceFlags)
    .values({ teacherId, postId, context: context.slice(0, 200), stems: stems.join(" ") })
    .onConflictDoNothing();
}

export async function unflagUnrelated(teacherId: number, postId: number, context: string) {
  const stems = stemsOf(context);
  if (!stems.length) return;
  const db = await getDb();
  await db
    .delete(relevanceFlags)
    .where(and(eq(relevanceFlags.teacherId, teacherId), eq(relevanceFlags.postId, postId), eq(relevanceFlags.stems, stems.join(" "))));
}

// מורה גררה פריט מההצעות אל שיעור: רושמים שהוא מתאים להקשר הזה.
export async function recordPick(teacherId: number, postId: number, context: string) {
  const stems = stemsOf(context);
  if (!stems.length) return;
  const db = await getDb();
  await db
    .insert(relevancePicks)
    .values({ teacherId, postId, context: context.slice(0, 200), stems: stems.join(" ") })
    .onConflictDoNothing();
}

// פריטים שכדאי להקפיץ בחיפוש הזה: מה שהמורה עצמה בחרה בהקשר דומה, ומה ש-PICK_PEER_THRESHOLD מורים אחרים בחרו.
// הכי מומלצים (נבחרו על ידי הכי הרבה מורים) ראשונים.
export async function boostedPostIds(teacherId: number, context: string, skip: number[]): Promise<number[]> {
  const stems = stemsOf(context);
  if (!stems.length) return [];
  const db = await getDb();
  const rows = await db.select({ postId: relevancePicks.postId, teacherId: relevancePicks.teacherId, stems: relevancePicks.stems }).from(relevancePicks);
  const skipSet = new Set(skip);
  const byPost = new Map<number, Set<number>>();
  for (const r of rows) {
    if (skipSet.has(r.postId) || !similar(stems, r.stems.split(" "))) continue;
    const teachers = byPost.get(r.postId) ?? new Set<number>();
    teachers.add(r.teacherId);
    byPost.set(r.postId, teachers);
  }
  return [...byPost.entries()]
    .filter(([, teachers]) => teachers.has(teacherId) || teachers.size >= PICK_PEER_THRESHOLD)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 40)
    .map(([postId]) => postId);
}

// פריטים להסתיר בחיפוש הזה: מה שהמורה עצמה סימנה בהקשר דומה, ומה שלפחות GLOBAL_FLAG_THRESHOLD מורים סימנו.
export async function hiddenPostIds(teacherId: number, context: string): Promise<number[]> {
  const stems = stemsOf(context);
  if (!stems.length) return [];
  const db = await getDb();
  const rows = await db
    .select({ postId: relevanceFlags.postId, teacherId: relevanceFlags.teacherId, stems: relevanceFlags.stems })
    .from(relevanceFlags);
  const mine = new Set<number>();
  const byPost = new Map<number, Set<number>>();
  for (const r of rows) {
    if (!similar(stems, r.stems.split(" "))) continue;
    if (r.teacherId === teacherId) mine.add(r.postId);
    const teachers = byPost.get(r.postId) ?? new Set<number>();
    teachers.add(r.teacherId);
    byPost.set(r.postId, teachers);
  }
  for (const [postId, teachers] of byPost) if (teachers.size >= GLOBAL_FLAG_THRESHOLD) mine.add(postId);
  return [...mine];
}

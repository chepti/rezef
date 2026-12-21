// "הניסיון הטוב ביותר": תלמיד שחזר על פעילות לא נענש על הטעות הראשונה. לכל שאלה נשמרת התשובה הטובה ביותר
// (נכון אם נענה נכון אי פעם), ומוצג כמה ניסיונות היו. קובץ טהור, בלי DB, כדי שישמש גם בשרת וגם בדפדפן.

export type AnswerLike = { id?: string; q?: string; concept?: string; correct: boolean | null; response?: string; expected?: string; at: number };
export type AttemptLike = { answers: AnswerLike[]; score: number | null; maxScore: number | null };
export type BestAnswer = AnswerLike & { key: string; tries: number };

export const pct = (correct: number, total: number) => (total ? Math.round((correct / total) * 100) : null);

// מושג אחד נכתב בכמה צורות רווח: מאחדים.
export const cleanConcept = (c: string | undefined) => (c ? c.replace(/\s+/g, " ").trim() : "");

// התשובה הטובה ביותר לכל שאלה שנבדקת אוטומטית, לאורך כל הניסיונות. tries = כמה פעמים נענתה השאלה.
export function bestGraded(attempts: AttemptLike[]): BestAnswer[] {
  const out = new Map<string, BestAnswer>();
  let loose = 0;
  for (const attempt of attempts) {
    for (const a of attempt.answers) {
      if (a.correct === null) continue;
      // שאלה בלי מזהה ובלי נוסח אי אפשר לאחד: כל תשובה נספרת לעצמה.
      const key = a.id ?? a.q ?? `#${loose++}`;
      const prev = out.get(key);
      if (!prev) out.set(key, { ...a, key, tries: 1 });
      else {
        prev.tries++;
        // נכון גובר על לא נכון; בין שתי טעויות נשמרת האחרונה.
        if (a.correct || !prev.correct) out.set(key, { ...a, key, tries: prev.tries, concept: a.concept ?? prev.concept, q: a.q ?? prev.q });
      }
    }
  }
  return [...out.values()];
}

// הציון הגבוה ביותר שדווח בפעילות, באחוזים.
export function bestScorePercent(attempts: AttemptLike[]): number | null {
  let best: number | null = null;
  for (const a of attempts) {
    if (a.score == null || !a.maxScore) continue;
    const p = Math.round((a.score / a.maxScore) * 100);
    if (best == null || p > best) best = p;
  }
  return best;
}

// אחוז ההצלחה של תלמיד בפעילות: לפי השאלות האוטומטיות (הטובה ביותר לכל שאלה), ואם אין, לפי הציון הגבוה.
export function bestPercent(attempts: AttemptLike[]): number | null {
  const graded = bestGraded(attempts);
  if (graded.length) return pct(graded.filter((a) => a.correct).length, graded.length);
  return bestScorePercent(attempts);
}

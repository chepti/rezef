// "הניסיון הטוב ביותר": תלמיד שחזר על פעילות לא נענש על הטעות הראשונה. לכל שאלה נשמרת התשובה הטובה ביותר
// (נכון אם נענה נכון אי פעם), ומוצג כמה ניסיונות היו. קובץ טהור, בלי DB, כדי שישמש גם בשרת וגם בדפדפן.

export type AnswerLike = { id?: string; q?: string; concept?: string; correct: boolean | null; response?: string; expected?: string; kind?: "poll"; hint?: boolean; at: number };
export type AttemptLike = { answers: AnswerLike[]; score: number | null; maxScore: number | null };
// firstTry: נענתה נכון כבר בפעם הראשונה. hint: אי פעם נעשה שימוש ברמז בשאלה הזו.
export type BestAnswer = AnswerLike & { key: string; tries: number; firstTry: boolean };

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
      if (!prev) out.set(key, { ...a, key, tries: 1, firstTry: a.correct });
      else {
        prev.tries++;
        prev.hint = prev.hint || a.hint;
        // נכון גובר על לא נכון; בין שתי טעויות נשמרת האחרונה.
        if (a.correct || !prev.correct) out.set(key, { ...a, key, tries: prev.tries, firstTry: prev.firstTry, hint: prev.hint, concept: a.concept ?? prev.concept, q: a.q ?? prev.q });
      }
    }
  }
  return [...out.values()];
}

// התפלגות תשובות בשאלות סקר: לכל תלמיד נספרת התשובה האחרונה שלו בכל שאלה (מותר לשנות דעה).
export type PollResult = { key: string; q: string; total: number; counts: Array<{ response: string; n: number }> };
export function pollResults(perStudent: AnswerLike[][]): PollResult[] {
  const norm = (r: string) => r.replace(/\s+/g, " ").trim().toLowerCase();
  const qs = new Map<string, { q: string; counts: Map<string, { response: string; n: number }>; total: number }>();
  for (const answers of perStudent) {
    const last = new Map<string, AnswerLike>();
    for (const a of answers) {
      if (a.kind !== "poll" || !a.response) continue;
      const key = a.id ?? a.q ?? "סקר";
      const prev = last.get(key);
      if (!prev || a.at >= prev.at) last.set(key, a);
    }
    for (const [key, a] of last) {
      const e = qs.get(key) ?? { q: a.q ?? key, counts: new Map(), total: 0 };
      const rk = norm(a.response ?? "");
      const c = e.counts.get(rk) ?? { response: (a.response ?? "").trim(), n: 0 };
      c.n++;
      e.counts.set(rk, c);
      e.total++;
      if (a.q) e.q = a.q;
      qs.set(key, e);
    }
  }
  return [...qs.entries()].map(([key, e]) => ({ key, q: e.q, total: e.total, counts: [...e.counts.values()].sort((x, y) => y.n - x.n) }));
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

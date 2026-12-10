// משך פריט: מפתח ותיק (five...) או מספר דקות כמחרוזת ("7"). שני הפורמטים נתמכים זה לצד זה.
const LEGACY: Record<string, { minutes: number; label: string }> = {
  five: { minutes: 5, label: "5 דק׳" },
  quarter: { minutes: 15, label: "15 דק׳" },
  half: { minutes: 30, label: "30 דק׳" },
  lesson: { minutes: 45, label: "45 דק׳" },
  double: { minutes: 90, label: "90 דק׳" },
};

export function minutesOf(d: string | null | undefined): number {
  if (!d) return 0;
  if (LEGACY[d]) return LEGACY[d].minutes;
  const n = Number(d);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

export function durationLabel(d: string | null | undefined): string {
  const m = minutesOf(d);
  return m ? `${m} דק׳` : "";
}

export const DURATION_PATTERN = /^(five|quarter|half|lesson|double|\d{1,3})$/;

"use client";

import { CalendarClock, MapPin, PauseCircle, SkipForward } from "lucide-react";
import { dateLabel, parseIso } from "@/lib/school-calendar";
import type { Topic } from "./board-topics";

export type PaceInfo = {
  thisWeek: string;
  hereLessonId: number | null;
  autoRevealSince: string | null;
  teachingWeeks: number;
  lastWeek: string | null;
};

type PaceLesson = { id: number; title: string; topicId: number | null; week?: string | null; kind?: string; skipped?: boolean };

// "13.12": יום ראשון של השבוע, בקצרה.
export function shortWeek(week: string): string {
  const d = new Date(parseIso(week));
  return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`;
}

// התווית שמתחת לכותרת השיעור: השבוע שלו, "השבוע", הרחבה, דילוג ושעות בתוכנית.
export function WeekChip({
  week,
  thisWeek,
  isHere,
  skipped,
  extension,
  hours,
  color,
}: {
  week: string | null;
  thisWeek: string | null;
  isHere: boolean;
  skipped: boolean;
  extension: boolean;
  hours: string | null;
  color: string;
}) {
  const past = !!week && !!thisWeek && week < thisWeek && !isHere;
  return (
    <div className="-mt-1 flex flex-wrap items-center gap-1.5 text-xs">
      {skipped ? (
        <span className="rounded-full bg-page px-2.5 py-0.5 text-muted" data-tip="השיעור לא תופס שבוע בקצב">
          מדלגים
        </span>
      ) : week ? (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${isHere ? "text-white" : past ? "bg-page text-muted" : "bg-page text-ink"}`}
          style={isHere ? { background: color } : undefined}
          data-tip={`מתוכנן ללמד בשבוע שמתחיל ב-${dateLabel(week)}. התאריך נקבע לפי מקום השיעור ברצף ולוח השנה, ומתעדכן כשמסדרים מחדש`}
        >
          {isHere && <MapPin size={12} strokeWidth={2} />}
          {isHere ? "השבוע" : `שבוע של ${shortWeek(week)}`}
        </span>
      ) : null}
      {extension && (
        <span className="rounded-full border border-line px-2.5 py-0.5 text-muted" data-tip="הרחבה או רשות בתוכנית הלימודים: נכנסים אם יש זמן">
          הרחבה
        </span>
      )}
      {hours && /\d/.test(hours) && (
        <span className="rounded-full border border-line px-2.5 py-0.5 text-muted" data-tip="השעות שתוכנית הלימודים מקצה לבלוק הזה">
          {hours} ש&apos; בתוכנית
        </span>
      )}
    </div>
  );
}

// פס הקצב מעל השיעורים: איפה אנחנו השבוע, מעבר לשם, "השבוע לא נלמד", והצעה לדלג על הרחבות כשהפריסה ארוכה מהשנה.
export function PaceStrip({
  pace,
  lessons,
  topics,
  onGoHere,
  onPause,
  onSkipExtensions,
}: {
  pace: PaceInfo;
  lessons: PaceLesson[];
  topics: Topic[];
  onGoHere: () => void;
  onPause: () => void;
  onSkipExtensions: () => void;
}) {
  const here = lessons.find((l) => l.id === pace.hereLessonId);
  const topic = here ? topics.find((t) => t.id === here.topicId) : undefined;
  // שיעורים שהקצב שלהם נופל אחרי סוף השנה.
  const overflow = pace.lastWeek ? lessons.filter((l) => !l.skipped && l.week && l.week > pace.lastWeek!).length : 0;
  const extensionsAhead = lessons.filter((l) => l.kind === "extension" && !l.skipped && l.week && l.week >= pace.thisWeek).length;
  if (lessons.length <= 1 && !here) return null;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-3xl border border-line bg-white px-4 py-2.5 text-sm">
      <CalendarClock size={17} strokeWidth={2} className="shrink-0 text-blue-dark" />
      {here ? (
        <>
          <span className="text-muted">השבוע:</span>
          <button type="button" className="min-w-0 truncate font-bold hover:underline" onClick={onGoHere} data-tip="מעבר לשיעור של השבוע">
            {here.title}
          </button>
          {topic && (
            <span className="rounded-full px-2.5 py-0.5 text-xs text-white" style={{ background: topic.color }}>
              {topic.name}
            </span>
          )}
        </>
      ) : (
        <span className="text-muted">אין שיעור לשבוע הזה ברצף.</span>
      )}
      <div className="ms-auto flex flex-wrap gap-2">
        {here && (
          <button type="button" className="btn btn-ghost !py-1.5" onClick={onPause} data-tip="השיעור של השבוע עובר לשבוע הבא, והשאר זזים איתו">
            <PauseCircle size={15} strokeWidth={2} /> השבוע לא נלמד
          </button>
        )}
        {overflow > 0 && extensionsAhead > 0 && (
          <button
            type="button"
            className="btn btn-ghost !py-1.5"
            onClick={onSkipExtensions}
            data-tip={`${overflow} שיעורים נופלים אחרי סוף השנה. דילוג על ${extensionsAhead} שיעורי ההרחבה שלפנינו יפנה להם מקום`}
          >
            <SkipForward size={15} strokeWidth={2} /> דילוג על הרחבות
          </button>
        )}
      </div>
    </div>
  );
}

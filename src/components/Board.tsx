"use client";

import { useDialog } from "./dialog";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  closestCorners,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDndMonitor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import TopicBar, { type Topic, topicTint } from "./board-topics";
import { ScrollArrows, LessonTimeline } from "./board-scroller";
import FlowGuide from "./board-flow";
import LessonView, { SessionDivider, sessionsOf } from "./board-lesson-view";
import { minutesOf } from "@/lib/duration";
import YearTimeline from "./board-year";
import Tour, { startTour } from "./Tour";
import { BOARD_TOUR } from "@/lib/tours";
import PublishDialog, { type Terms } from "./board-publish";
import PublishLessonDialog from "./board-publish-lesson";
import PreviewDialog from "./board-preview";
import LinkPreviewDialog from "./board-link-preview";
import LessonMode from "./board-lesson-mode";
import { Menu, MenuDivider, MenuItem, PickPill } from "./ui-menu";
import SubmissionsDialog from "./board-submissions";
import HelpDialog from "./board-help";
import StudentManage from "./board-student-manage";
import { imageFiles, imageFileToDataUrl } from "./image-upload";
import GroupSettings from "./board-settings";
import { PaceStrip, WeekChip, type PaceInfo } from "./board-pace";
import NoteCard from "./board-note";
import PlaceMode, { type PlacingItem } from "./board-place";
import { RichEditor } from "./rich-text";
import { ActivityDialog, HtmlDialog, looksLikeHtml, type HtmlTarget } from "./board-html";
import {
  ChartColumn,
  Check,
  CodeXml,
  Files,
  Pencil,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  CircleHelp,
  Copy,
  GripVertical,
  Info,
  Image as ImageIcon,
  Layers,
  Dumbbell,
  File as FileGeneric,
  FileText,
  Gamepad2,
  LayoutTemplate,
  Lightbulb,
  Library,
  Link2,
  Eye,
  LifeBuoy,
  ExternalLink,
  EyeOff,
  GraduationCap,
  ListChecks,
  MapPin,
  MapPinXInside,
  SkipForward,
  MonitorPlay,
  MoreHorizontal,
  Pin,
  Plus,
  Presentation,
  Printer,
  Send,
  Settings2,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  UserRoundCheck,
  Video,
  X,
  Maximize,
  Scissors,
  Star,
} from "lucide-react";

type Item = {
  id: number;
  url: string;
  title: string;
  imageUrl: string | null;
  siteName: string | null;
  kind: string;
  contentType: string | null;
  publishedPostId: number | null;
  openstuffPostId: number | null;
  meta: { classes?: string[]; subjects?: string[]; author?: string; titleGeneric?: boolean };
};
type LessonItem = {
  id: number;
  lessonId: number;
  itemId: number;
  phase: string | null;
  note: string;
  isAssignment: boolean;
  instructions?: string;
  featured?: boolean;
  duration: string | null;
  shareNote: boolean;
  sessionBreak?: boolean;
  item: Item;
};
type Lesson = {
  id: number;
  title: string;
  topicId: number | null;
  publishedCollectionUrl: string | null;
  openedAt: string | null;
  goals?: string;
  recap?: string;
  items: LessonItem[];
  // הקצב: השבוע (יום ראשון) שהשיעור אמור להילמד בו, הרחבה, ודילוג.
  week?: string | null;
  kind?: string;
  skipped?: boolean;
  hours?: string | null;
};
type CrossItem = { id: number; note: string; topicId: number | null; duration: string | null; item: Item };
type BoardData = {
  group: { id: number; name: string; className: string | null; subjectName: string | null; tags: string[]; joinCode: string };
  sequence: { id: number; currentTopicId: number | null; visibility: string };
  topics: Topic[];
  lessons: Lesson[];
  crossItems: CrossItem[];
  pace?: PaceInfo;
  viewer?: { isEditor: boolean; isAdmin: boolean; digest?: boolean };
};
type ItemPatch = Partial<Pick<LessonItem, "phase" | "note" | "isAssignment" | "instructions" | "duration" | "shareNote" | "sessionBreak">>;

// מה שנגרר מהמחסן: קישור מחומר פתוח (ייווצר פריט) או פריט קיים של המורה.
type WhCard =
  | { kind: "os"; key: string; postId: number; url: string; title: string; imageUrl: string | null; contentType: string | null; tags: string[] }
  | { kind: "item"; key: string; itemId: number; url: string; title: string; imageUrl: string | null; contentType: string | null; tags: string[]; placed: number }
  // פריט מרצף משותף של מורה שאני עוקבת אחריה. בגרירה הוא מועתק אליי כפריט חדש.
  | { kind: "peer"; key: string; itemId: number; itemKind: string; url: string; title: string; imageUrl: string | null; contentType: string | null; tags: string[]; teacher: string };

const PHASES = [
  { name: "הקניה", icon: Lightbulb },
  { name: "תרגול", icon: Dumbbell },
  { name: "הערכה", icon: ClipboardCheck },
  { name: "רקע", icon: Library },
  { name: "העשרה", icon: Sparkles },
] as const;
// אותה סקאלה ואותם אייקונים כמו "כמה זמן" בטופס ההעלאה של חומר פתוח.
const DURATIONS = [
  { key: "five", label: "חמש דקות", minutes: 5 },
  { key: "quarter", label: "רבע שעה", minutes: 15 },
  { key: "half", label: "חצי שעה", minutes: 30 },
  { key: "lesson", label: "שיעור", minutes: 45 },
  { key: "double", label: "שני שיעורים", minutes: 90 },
  { key: "unit", label: "יחידה ארוכה", minutes: 0 },
] as const;
// "יחידה ארוכה" נפרשת על כמה מפגשים, ולכן מתאימה רק לקישורים הכלליים ולא לפריט בתוך שיעור.
const LESSON_DURATIONS = DURATIONS.filter((d) => d.key !== "unit");

const WEDGES: Record<string, string> = {
  five: "M12 12 L12 5.8 A6.2 6.2 0 0 1 15.1 6.63 Z",
  quarter: "M12 12 L12 5.8 A6.2 6.2 0 0 1 18.2 12 Z",
  half: "M12 12 L12 5.8 A6.2 6.2 0 0 1 12 18.2 Z",
  lesson: "M12 12 L12 5.8 A6.2 6.2 0 1 1 5.8 12 Z",
};

function DurationIcon({ kind, size = 16 }: { kind: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (WEDGES[kind]) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path fill="currentColor" stroke="none" d={WEDGES[kind]} />
      </svg>
    );
  }
  if (kind === "double") {
    return (
      <svg {...common}>
        <path d="M5 22h14" />
        <path d="M5 2h14" />
        <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
        <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 10h18" />
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <path d="M8 14h.01" />
      <path d="M12 14h.01" />
      <path d="M16 14h.01" />
      <path d="M8 18h.01" />
      <path d="M12 18h.01" />
    </svg>
  );
}

// הסימן של חומר פתוח (הסלסול והנקודה מהלוגו), ולא ספר פתוח שנקרא בהמון דרכים אחרות.

// סוג התוכן הוא הקטגוריות של חומר פתוח, עם אותם אייקונים שהאתר משתמש בהם בכרטיסים.
const CONTENT_TYPES = [
  { name: "סרטון", icon: Video },
  { name: "מצגת", icon: Presentation },
  { name: "להדפסה", icon: Printer },
  { name: "מערך שיעור", icon: FileText },
  { name: "פעילות", icon: Gamepad2 },
  { name: "כלי דיגיטלי", icon: Smartphone },
  { name: "תבנית", icon: LayoutTemplate },
  { name: "אחר", icon: FileGeneric },
] as const;
const TYPE_ICON: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  ...Object.fromEntries(CONTENT_TYPES.map((t) => [t.name, t.icon])),
  // תמונה שהמורה הדביקה: לא קטגוריה של חומר פתוח (ולכן לא בבורר הסוגים), אבל עם אייקון משלה.
  תמונה: ImageIcon,
};
// גוון לכל סוג, כדי לזהות אותו במבט (על העיגול של הפריט במאגר ועל האייקון ברצועה).
const TYPE_COLOR: Record<string, string> = {
  סרטון: "#e5484d",
  מצגת: "#4f6cd6",
  להדפסה: "#0e9f8a",
  "מערך שיעור": "#8a63d2",
  פעילות: "#f2702f",
  "כלי דיגיטלי": "#0f8fb8",
  תבנית: "#b7791f",
  תמונה: "#c2410c",
  אחר: "#5b6472",
};
// ניחוש כשעוד אין סוג שמור (קישור חיצוני חדש, או פריט לפני המילוי הראשוני).
const KIND_TO_TYPE: Record<string, string> = {
  youtube: "סרטון",
  video: "סרטון",
  slides: "מצגת",
  doc: "מערך שיעור",
  file: "להדפסה",
  game: "פעילות",
};
function typeOf(item: { kind: string; contentType?: string | null }): string {
  if (item.kind === "image") return "תמונה";
  return item.contentType ?? KIND_TO_TYPE[item.kind] ?? "אחר";
}

// קוד הטמעה קצר (למשל מ-Canva או יוטיוב) הופך לקישור שבתוכו, במקום להיפתח כפעילות HTML.
function iframeSrc(text: string): string | null {
  const t = text.trim();
  if (t.length > 4000 || /<script/i.test(t)) return null;
  const m = t.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  if (!m) return null;
  const src = m[1].replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/");
  return /^https?:\/\//i.test(src) ? src : src.startsWith("//") ? `https:${src}` : null;
}

function extractUrls(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s));
}

async function api(path: string, method: string, body?: unknown) {
  const res = await fetch(path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    // תשובה בלי JSON (למשל 502 בזמן שהשרת מתעדכן) מקבלת הסבר, ולא "שגיאה" סתמית.
    throw new Error(data?.error ?? (res.status >= 500 ? "השרת לא ענה כרגע. נסו שוב בעוד רגע" : "שגיאה"));
  }
  return res.json();
}

// הדבקה של הרבה קישורים נשלחת בקבוצות, כדי שלא תיפול על מגבלת הבקשה ולא תיתקע על קישור איטי.
const URL_CHUNK = 20;
function chunk<T>(arr: T[], size = URL_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function itemTags(item: Item): string[] {
  return [...(item.meta.classes ?? []).slice(0, 3).map((c) => `כיתה ${c}`), ...(item.meta.subjects ?? []).slice(0, 2)];
}

function Thumb({ item, size }: { item: { imageUrl: string | null; kind: string; contentType?: string | null }; size: number }) {
  const Icon = TYPE_ICON[typeOf(item)] ?? FileGeneric;
  return (
    <div className="shrink-0 rounded-lg overflow-hidden bg-blue-soft" style={{ width: size, height: size }}>
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt="" draggable={false} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="h-full w-full flex items-center justify-center text-blue">
          <Icon size={Math.round(size * 0.5)} strokeWidth={2} />
        </div>
      )}
    </div>
  );
}

/* ---------- רצועת פריט בשיעור ---------- */

function ItemRow({
  li,
  expanded,
  onToggle,
  onChange,
  onDelete,
  onPublish,
  onType,
  subs,
  rating,
  onSubs,
  onPreview,
  act,
  onActivity,
  onEditHtml,
  onRename,
}: {
  li: LessonItem;
  expanded: boolean;
  onToggle: () => void;
  onChange: (patch: ItemPatch) => void;
  onDelete: () => void;
  onPublish: () => void;
  onType: (type: string) => void;
  subs?: { submitted: number; help: number; members: number };
  // ממוצע דירוג התלמידים, מוצג רק כשדירגו לפחות חמישה.
  rating?: { avg: number; n: number };
  onSubs: () => void;
  onPreview: () => void;
  // פעילות HTML: כמה תלמידים עבדו בה ומה אחוז ההצלחה הממוצע.
  act?: { students: number; percent: number | null; members: number };
  onActivity: () => void;
  onEditHtml: () => void;
  onRename: (title: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `li-${li.id}` });
  const [note, setNote] = useState(li.note);
  const [instructions, setInstructions] = useState(li.instructions ?? "");
  // שינוי שם: לחיצה כפולה על הכותרת או על העיפרון. נשמר ב-Enter או ביציאה מהשדה, ו-Esc מבטל.
  // כותרת שנשלפה גנרית (Canva, סרקוני...): שדה השם נפתח מיד כדי שהמורה תשלים אותו.
  const [renaming, setRenaming] = useState(Boolean(li.item.meta?.titleGeneric));
  const [draft, setDraft] = useState(li.item.title);
  const itemType = typeOf(li.item);
  const TypeIcon = TYPE_ICON[itemType] ?? FileGeneric;
  const durMin = minutesOf(li.duration);
  const duration = durMin ? { label: `${durMin} דקות` } : undefined;
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  // רקע טקסטואלי מהפריסה: כרטיס משלו, בלי קישור, תצוגה מקדימה או פרסום.
  if (li.item.kind === "note") {
    return (
      <div
        ref={setNodeRef}
        style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }}
        className={`relative rounded-xl border border-dashed bg-white ${expanded ? "border-line shadow-sm" : "border-line/70"}`}
      >
        <NoteCard
          title={li.item.title}
          text={String((li.item.meta as { text?: string }).text ?? "")}
          expanded={expanded}
          onToggle={onToggle}
          onDelete={onDelete}
          dragHandle={{ ...attributes, ...listeners } as React.HTMLAttributes<HTMLDivElement>}
        />
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }}
      className={`relative bg-white border rounded-xl ${expanded ? "border-line shadow-sm" : "border-line/70"}`}
    >
      {/* משך מתוכנן: קו כתום בקצה הכרטיס. המשמעות בריחוף, והבורר בפרטים. */}
      {duration && (
        <span className="absolute inset-y-2 end-1 flex w-2 justify-center">
          <span className="block h-full w-[3px] rounded-full bg-orange" data-tip={`משך: ${duration.label}`} data-tip-edge="left" />
        </span>
      )}
      {/* השורה הסגורה: תמונה עם תג סוג, שם, ורק מצבים שיש להם משמעות (זמן, מטלה, נתוני שימוש). כל השאר בפרטים. */}
      <div className="flex items-center gap-2.5 p-1.5 cursor-grab touch-none" {...attributes} {...listeners}>
        <span className="relative shrink-0">
          <Thumb item={li.item} size={expanded ? 44 : 36} />
          <span
            className="absolute -bottom-1 -start-1 flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded-full text-white ring-2 ring-white"
            style={{ background: TYPE_COLOR[itemType] ?? "var(--ink)" }}
          >
            <TypeIcon size={10} strokeWidth={2.5} />
          </span>
        </span>
        {renaming ? (
          <input
            className="field !rounded-lg !py-1 min-w-0 flex-1 text-sm"
            value={draft}
            maxLength={200}
            autoFocus
            aria-label="שם הפריט"
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setDraft(e.target.value)}
            onPointerDown={stop}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setDraft(li.item.title);
                setRenaming(false);
                // דילוג על ההשלמה סוגר את הבקשה, כדי שהשדה לא ייפתח שוב בכל טעינה.
                if (li.item.meta?.titleGeneric) onRename(li.item.title);
              }
            }}
            onBlur={() => {
              const next = draft.replace(/\s+/g, " ").trim();
              setRenaming(false);
              if (next && (next !== li.item.title || li.item.meta?.titleGeneric)) onRename(next);
              else setDraft(li.item.title);
            }}
          />
        ) : (
          <button
            type="button"
            className={`min-w-0 flex-1 text-start font-medium leading-snug hover:text-blue-dark ${expanded ? "line-clamp-2 text-[0.95rem]" : "truncate text-sm"}`}
            aria-expanded={expanded}
            onClick={onToggle}
            onDoubleClick={() => {
              setDraft(li.item.title);
              setRenaming(true);
            }}
          >
            {li.item.title}
          </button>
        )}
        <div className="flex items-center gap-1.5 text-muted shrink-0">
          {li.isAssignment &&
            (subs && subs.members > 0 ? (
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums transition hover:bg-orange/20 ${
                  subs.help > 0 ? "bg-coral/15 text-coral" : "bg-orange/10 text-orange"
                }`}
                data-tip={subs.help > 0 ? `הגישו ${subs.submitted} מתוך ${subs.members}, ${subs.help} ביקשו עזרה. לחצו לצפייה` : `הגישו ${subs.submitted} מתוך ${subs.members}. לחצו לצפייה`}
                aria-label="צפייה בהגשות"
                onPointerDown={stop}
                onClick={onSubs}
              >
                <Pin size={12} strokeWidth={2} />
                {subs.submitted}/{subs.members}
              </button>
            ) : (
              !expanded && (
                <span className="text-orange" data-tip="מטלת הגשה">
                  <Pin size={14} strokeWidth={2} />
                </span>
              )
            ))}
          {rating && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium tabular-nums text-amber-700"
              data-tip={`ממוצע הדירוג של ${rating.n} תלמידים (כוכבים, מתוך 5)`}
            >
              <Star size={12} strokeWidth={2} className="fill-amber-400" /> {rating.avg}
            </span>
          )}
          {li.item.kind === "html" && (
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full bg-blue-soft px-2 py-0.5 text-xs font-medium tabular-nums text-blue-dark transition hover:bg-blue/20"
              data-tip={
                act && act.members > 0
                  ? `עבדו ${act.students} מתוך ${act.members}${act.percent != null ? `, הצלחה ממוצעת ${act.percent}%` : ""}. לחצו לנתונים`
                  : "נתוני השימוש של התלמידים בפעילות"
              }
              aria-label="נתוני שימוש"
              onPointerDown={stop}
              onClick={onActivity}
            >
              <ChartColumn size={12} strokeWidth={2} />
              {act && act.members > 0 ? `${act.students}/${act.members}` : null}
            </button>
          )}
          <button
            type="button"
            className="btn-icon !p-1"
            aria-label={expanded ? "סגירת פרטי הפריט" : "פתיחת פרטי הפריט"}
            aria-expanded={expanded}
            onPointerDown={stop}
            onClick={onToggle}
          >
            {expanded ? <ChevronUp size={15} strokeWidth={2} /> : <ChevronDown size={15} strokeWidth={2} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="flex flex-col gap-2.5 px-2.5 pb-2.5 pt-1" onPointerDown={stop}>
          {/* קודם ההערה: זה מה שהמורה כותבת הכי הרבה. */}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== li.note && onChange({ note })}
            placeholder="איך אשתמש בזה בשיעור?"
            rows={2}
            className="block w-full rounded-xl border border-line bg-page/60 px-3 py-2 text-sm outline-none resize-none focus:border-blue"
          />

          {/* שלושה בוררים עם שם, ומתג מטלה. כל אחד נפתח לרשימה עם שמות מלאים. */}
          <div className="flex flex-wrap items-center gap-1.5">
            <PickPill
              label="סוג"
              tone="ink"
              value={itemType}
              options={[
                ...CONTENT_TYPES.filter((t) => t.name !== "תבנית").map((t) => ({
                  key: t.name as string,
                  label: t.name as string,
                  icon: (
                    <span style={{ color: TYPE_COLOR[t.name] }}>
                      <t.icon size={14} strokeWidth={2} />
                    </span>
                  ),
                })),
                // "תמונה" אינה קטגוריה לבחירה, אבל מוצגת כשהיא הסוג הנוכחי.
                ...(itemType === "תמונה" ? [{ key: "תמונה", label: "תמונה", icon: <ImageIcon size={14} strokeWidth={2} /> }] : []),
              ]}
              onPick={(key) => key && key !== "תמונה" && onType(key)}
            />
            <PickPill
              label="שלב"
              value={li.phase}
              clearLabel="ללא שלב"
              options={PHASES.map((p) => ({ key: p.name as string, label: p.name as string, icon: <p.icon size={14} strokeWidth={2} /> }))}
              onPick={(key) => onChange({ phase: key })}
            />
            <PickPill
              label="משך"
              tone="orange"
              value={li.duration}
              clearLabel="ללא משך"
              options={LESSON_DURATIONS.map((d) => ({ key: d.key as string, label: d.label as string, icon: <DurationIcon kind={d.key} size={14} /> }))}
              onPick={(key) => onChange({ duration: key })}
            />
            <button
              type="button"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                li.isAssignment ? "border-orange/50 bg-orange/10 text-orange" : "border-line bg-white text-muted hover:border-blue"
              }`}
              aria-pressed={li.isAssignment}
              data-tip={li.isAssignment ? "התלמידים מגישים את הפריט הזה. לחצו לביטול" : "סימון כמטלה: התלמידים יגישו תשובה או קישור"}
              onClick={() => onChange({ isAssignment: !li.isAssignment })}
            >
              <Pin size={13} strokeWidth={2} /> מטלה
            </button>
          </div>

          {/* מטלה: חלונית קטנה להנחיות שהתלמידים יראו בפאנל הצד. */}
          {li.isAssignment && (
            <div className="rounded-xl border border-orange/30 bg-orange/5 p-2.5">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-orange">
                <Pin size={12} strokeWidth={2} /> הנחיות לתלמידים למטלה
              </p>
              <RichEditor
                value={instructions}
                onChange={setInstructions}
                onBlur={() => instructions !== (li.instructions ?? "") && onChange({ instructions })}
                placeholder="מה התלמידים צריכים לעשות עם הפריט? למשל: צפו בסרטון וענו על שתי שאלות"
              />
            </div>
          )}

          {/* פעולות: שתי הנפוצות בשם מלא, והשאר בתפריט "עוד". */}
          <div className="flex items-center gap-1.5">
            <button type="button" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-blue-dark transition hover:bg-blue-soft" onClick={onPreview}>
              <Info size={14} strokeWidth={2} /> תצוגה מקדימה
            </button>
            <a
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-blue-dark transition hover:bg-blue-soft"
              href={li.item.url}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
            >
              <ExternalLink size={14} strokeWidth={2} /> פתיחה
            </a>
            <span className="ms-auto min-w-0 truncate text-[0.7rem] text-muted">
              {li.item.kind === "openstuff" ? "חומר פתוח" : (li.item.siteName ?? "קישור חיצוני")}
            </span>
            <Menu ariaLabel="פעולות נוספות" tip="עוד" button={<MoreHorizontal size={16} strokeWidth={2} />}>
              {(close) => (
                <>
                  <MenuItem
                    icon={<Pencil size={15} strokeWidth={2} />}
                    label="שינוי שם"
                    hint="מתעדכן בכל השיעורים שבהם הפריט מופיע"
                    onSelect={() => {
                      close();
                      setDraft(li.item.title);
                      setRenaming(true);
                    }}
                  />
                  <MenuItem
                    icon={<Scissors size={15} strokeWidth={2} />}
                    label="מפגש חדש מכאן"
                    hint="פיצול השיעור: קו מפריד לפני הפריט הזה"
                    checked={Boolean(li.sessionBreak)}
                    onSelect={() => {
                      onChange({ sessionBreak: !li.sessionBreak });
                      close();
                    }}
                  />
                  {li.item.kind === "openstuff" && (
                    <MenuItem
                      icon={<Share2 size={15} strokeWidth={2} />}
                      label="שיתוף ההערה בחומר פתוח"
                      hint={li.shareNote ? "ההערה מוצגת בעמוד הפריט, עם שמך" : "ההערה פרטית"}
                      checked={li.shareNote}
                      onSelect={() => {
                        onChange({ shareNote: !li.shareNote });
                        close();
                      }}
                    />
                  )}
                  {li.item.kind !== "openstuff" &&
                    (li.item.publishedPostId ? (
                      <MenuItem icon={<Check size={15} strokeWidth={2} />} label="נשלח לחומר פתוח" hint="ממתין לאישור" disabled />
                    ) : (
                      <MenuItem
                        icon={<Send size={15} strokeWidth={2} />}
                        label="פרסום בחומר פתוח"
                        onSelect={() => {
                          close();
                          onPublish();
                        }}
                      />
                    ))}
                  {li.item.kind === "html" && (
                    <MenuItem
                      icon={<CodeXml size={15} strokeWidth={2} />}
                      label="עדכון הקוד של הפעילות"
                      onSelect={() => {
                        close();
                        onEditHtml();
                      }}
                    />
                  )}
                  <MenuDivider />
                  <MenuItem
                    icon={<X size={15} strokeWidth={2} />}
                    label="הסרה מהשיעור"
                    danger
                    onSelect={() => {
                      close();
                      onDelete();
                    }}
                  />
                </>
              )}
            </Menu>
          </div>
        </div>
      )}
    </div>
  );
}

function PasteZone({
  onUrls,
  busy,
  compact,
  onHtml,
  onImages,
}: {
  onUrls: (urls: string[]) => void;
  busy: boolean;
  compact?: boolean;
  // כשמוגדר: אפשר להדביק כאן גם קוד HTML שלם, ויש כפתור שפותח את חלון ההדבקה.
  onHtml?: (html?: string) => void;
  // כשמוגדר: אפשר להדביק, לגרור או לבחור תמונות (כמה בבת אחת).
  onImages?: (files: File[]) => void;
}) {
  const [value, setValue] = useState("");
  const picker = useRef<HTMLInputElement | null>(null);
  function submit(text: string) {
    const urls = extractUrls(text);
    if (urls.length) {
      onUrls(urls);
      setValue("");
    }
  }
  return (
    <div
      className={`flex items-center gap-1 rounded-xl border border-dashed border-blue/40 bg-blue-soft/40 ${compact ? "px-2 py-1.5" : "p-2.5"}`}
      // גרירת קבצי תמונה מהמחשב ישר לשדה.
      onDragOver={(e) => onImages && e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        const images = onImages ? imageFiles(e.dataTransfer.files) : [];
        if (images.length) {
          e.preventDefault();
          e.stopPropagation();
          onImages?.(images);
        }
      }}
    >
      {/* שלושה סוגי הדבקה: תמונה, קישור וקוד הטמעה. הכפתורים מסמנים מה אפשר, והאייקון האחרון אומר שאפשר כמה בבת אחת. */}
      <span className="flex shrink-0 items-center gap-0.5 text-blue-dark">
        {onImages && (
          <>
            <button
              type="button"
              className="btn-icon !p-1 !text-blue-dark"
              data-tip="תמונה: מדביקים (Ctrl+V), גוררים או בוחרים קבצים, כמה בבת אחת"
              aria-label="הוספת תמונות"
              disabled={busy}
              onClick={() => picker.current?.click()}
            >
              <ImageIcon size={16} strokeWidth={2} />
            </button>
            <input
              ref={picker}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              hidden
              onChange={(e) => {
                const images = imageFiles(e.target.files);
                if (images.length) onImages(images);
                e.target.value = "";
              }}
            />
          </>
        )}
        <span className="p-1" data-tip="קישורים: אפשר להדביק כמה בבת אחת, שורה לכל קישור">
          <Link2 size={16} strokeWidth={2} />
        </span>
        {onHtml && (
          <button
            type="button"
            className="btn-icon !p-1 !text-blue-dark"
            data-tip="קוד הטמעה או HTML: משחק, לומדה או סימולציה מקנבס של בינה, עם נתוני שימוש"
            aria-label="הדבקת קוד HTML"
            onClick={() => onHtml()}
          >
            <CodeXml size={16} strokeWidth={2} />
          </button>
        )}
      </span>
      <input
        className="w-full min-w-0 bg-transparent outline-none text-sm font-medium placeholder:text-blue-dark/70 text-center"
        placeholder={busy ? "מוסיפים…" : "הדביקו"}
        value={value}
        disabled={busy}
        onChange={(e) => setValue(e.target.value)}
        onPaste={(e) => {
          // תמונה מהלוח (צילום מסך או "העתק תמונה") נכנסת ישר לשיעור.
          const images = onImages ? imageFiles(e.clipboardData.files) : [];
          if (images.length) {
            e.preventDefault();
            onImages?.(images);
            return;
          }
          const text = e.clipboardData.getData("text");
          const embedded = iframeSrc(text);
          if (embedded) {
            e.preventDefault();
            onUrls([embedded]);
            return;
          }
          if (onHtml && looksLikeHtml(text)) {
            e.preventDefault();
            onHtml(text);
            return;
          }
          if (extractUrls(text).length) {
            e.preventDefault();
            submit(text);
          }
        }}
        onKeyDown={(e) => e.key === "Enter" && submit(value)}
        aria-label="הדבקת קישורים ותמונות"
      />
      <span className="shrink-0 p-1 text-blue-dark/60" data-tip="אפשר להדביק, לגרור או לבחור כמה פריטים בבת אחת" aria-hidden>
        <Files size={16} strokeWidth={2} />
      </span>
    </div>
  );
}

/* ---------- עמודת שיעור ---------- */

// כמה תלמידים בקבוצה, ולכל מטלה כמה הגישו וכמה ביקשו עזרה.
type SubCounts = { members: number; counts: Record<number, { submitted: number; help: number; rating?: { avg: number; n: number } }> };
// לכל פעילות HTML: כמה תלמידים עבדו בה ואחוז ההצלחה הממוצע.
type ActCounts = Record<number, { students: number; percent: number | null }>;

function LessonColumn({
  lesson,
  index,
  color,
  active,
  dropTarget,
  dragging,
  busy,
  onEnter,
  onLeave,
  onAddUrls,
  onRename,
  onTitleDraft,
  onItemChange,
  onItemDelete,
  onPublish,
  onItemType,
  onItemRename,
  subCounts,
  onSubs,
  onPreview,
  onAddImages,
  onPublishLesson,
  onPresent,
  onExpand,
  onToggleOpen,
  onDelete,
  actCounts,
  onActivity,
  onHtml,
  thisWeek,
  isHere,
  onPace,
}: {
  thisWeek: string | null;
  isHere: boolean;
  onPace: (action: "here" | "skip" | "extension") => void;
  onDelete: () => void;
  actCounts: ActCounts;
  onActivity: (li: LessonItem) => void;
  onHtml: (target: HtmlTarget) => void;
  lesson: Lesson;
  index: number;
  color: string;
  active: boolean;
  dropTarget: boolean;
  dragging: boolean;
  busy: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onAddUrls: (urls: string[]) => void;
  onRename: (title: string) => void;
  onTitleDraft: (title: string) => void;
  onItemChange: (id: number, patch: ItemPatch) => void;
  onItemDelete: (id: number) => void;
  onPublish: (li: LessonItem) => void;
  onItemType: (itemId: number, type: string) => void;
  onItemRename: (itemId: number, title: string) => void;
  subCounts: SubCounts;
  onSubs: (li: LessonItem) => void;
  onPreview: (li: LessonItem) => void;
  onAddImages: (files: File[]) => void;
  onPublishLesson: () => void;
  onPresent: () => void;
  onExpand: () => void;
  onToggleOpen: () => void;
}) {
  // אותו אלמנט הוא גם יעד לשחרור פריטים (lesson-) וגם שיעור שאפשר לסדר בגרירה (ls-).
  const { setNodeRef: setDropRef } = useDroppable({ id: `lesson-${lesson.id}` });
  const { attributes, listeners, setNodeRef: setSortRef, transform, transition, isDragging } = useSortable({ id: `ls-${lesson.id}` });
  const [title, setTitle] = useState(lesson.title);
  // אקורדיון: הפריטים דחוסים, ורק אחד נפתח בכל פעם (בלחיצה על החץ שלו).
  const [openItem, setOpenItem] = useState<number | null>(null);
  const sess = sessionsOf(lesson.items);

  return (
    <section
      ref={(node) => {
        setSortRef(node);
        setDropRef(node);
      }}
      id={`lesson-col-${lesson.id}`}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : lesson.skipped ? 0.6 : 1,
        borderColor: active && !dropTarget ? color : isHere && !dropTarget ? topicTint(color, 70) : undefined,
      }}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        // קובץ תמונה שנגרר מהמחשב נשמר ונהיה פריט שמוצג על המסך.
        const images = imageFiles(e.dataTransfer.files);
        if (images.length) {
          e.preventDefault();
          onAddImages(images);
          return;
        }
        // קובץ HTML שנגרר מהמחשב (למשל הורדה של ארטיפקט) נפתח בחלון ההדבקה.
        const htmlFile = [...e.dataTransfer.files].find((f) => f.type === "text/html" || /\.html?$/i.test(f.name));
        if (htmlFile) {
          e.preventDefault();
          htmlFile.text().then((html) => onHtml({ lessonId: lesson.id, html }));
          return;
        }
        const text = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
        const urls = extractUrls(text);
        if (urls.length) {
          e.preventDefault();
          onAddUrls(urls);
        }
      }}
      className={`w-[min(20rem,calc(100vw-4.5rem))] shrink-0 rounded-3xl border-2 p-3.5 flex flex-col gap-2.5 transition-all ${
        dropTarget
          ? "border-blue bg-blue-soft shadow-lg ring-4 ring-blue/20"
          : active
            ? "bg-white shadow-lg"
            : "border-transparent bg-white shadow-sm"
      }`}
    >
      <div className="flex items-center gap-2">
        <button
          className="btn-icon cursor-grab touch-none !p-1 -ms-1"
          data-tip="גרירה לשינוי סדר השיעורים"
          aria-label="גרירת שיעור"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={16} strokeWidth={2} />
        </button>
        <span
          className="h-7 w-7 shrink-0 rounded-full text-white text-sm font-bold flex items-center justify-center"
          style={{ background: color }}
        >
          {index + 1}
        </span>
        <span className="min-w-0 flex-1" data-tip={title} data-tip-wrap="">
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              onTitleDraft(e.target.value);
            }}
            onBlur={() => title.trim() && title !== lesson.title && onRename(title)}
            className="w-full min-w-0 bg-transparent font-bold text-lg outline-none"
            aria-label="שם השיעור"
          />
        </span>
      </div>
      {/* הכפתורים בשורה נפרדת, כדי שלכותרת יהיה את כל הרוחב. */}
      <div className="-mt-1 flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <WeekChip week={lesson.week ?? null} thisWeek={thisWeek} isHere={isHere} skipped={Boolean(lesson.skipped)} extension={lesson.kind === "extension"} hours={lesson.hours ?? null} color={color} />
        </div>
        {/* מצב אחד שחשוב לראות (פתוח לתלמידים), פעולה ראשית אחת (הצגה), והשאר בתפריט. */}
        {lesson.openedAt && (
          <span className="shrink-0 text-green-600" data-tip="השיעור פתוח לתלמידים">
            <Eye size={16} strokeWidth={2} />
          </span>
        )}
        <button type="button" className="btn-icon shrink-0 !p-1" data-tip="תצוגה מרווחת של השיעור" aria-label="תצוגה מרווחת" onClick={onExpand}>
          <Maximize size={16} strokeWidth={2} />
        </button>
        {lesson.items.length > 0 && (
          <button
            type="button"
            className="btn-icon shrink-0 !p-1 !text-blue-dark"
            data-tip="הצגה בכיתה במסך מלא"
            aria-label="מצב שיעור"
            onClick={onPresent}
          >
            <MonitorPlay size={17} strokeWidth={2} />
          </button>
        )}
        <Menu ariaLabel="פעולות השיעור" tip="עוד" button={<MoreHorizontal size={17} strokeWidth={2} />} width={240}>
          {(close) => (
            <>
              {!isHere && (
                <MenuItem
                  icon={<MapPin size={15} strokeWidth={2} />}
                  label="אנחנו כאן"
                  hint="השיעור הזה נלמד השבוע, והבאים ממשיכים ממנו"
                  onSelect={() => {
                    close();
                    onPace("here");
                  }}
                />
              )}
              <MenuItem
                icon={<SkipForward size={15} strokeWidth={2} />}
                label={lesson.skipped ? "החזרה לקצב" : "דילוג על השיעור"}
                hint={lesson.skipped ? "השיעור יחזור לתפוס שבוע" : "השיעור נשאר ברצף, והבאים מתקדמים בשבוע"}
                checked={Boolean(lesson.skipped)}
                onSelect={() => {
                  close();
                  onPace("skip");
                }}
              />
              <MenuItem
                icon={<Sparkles size={15} strokeWidth={2} />}
                label="שיעור הרחבה"
                hint="סימון בלבד: חומר העשרה או רשות בתוכנית"
                checked={lesson.kind === "extension"}
                onSelect={() => {
                  close();
                  onPace("extension");
                }}
              />
              <MenuDivider />
              <MenuItem
                icon={lesson.openedAt ? <EyeOff size={15} strokeWidth={2} /> : <Eye size={15} strokeWidth={2} />}
                label={lesson.openedAt ? "הסתרה מהתלמידים" : "פתיחה לתלמידים"}
                hint={lesson.openedAt ? "השיעור מוצג עכשיו בדף הקבוצה שלהם" : "התלמידים יראו את השיעור בדף הקבוצה"}
                onSelect={() => {
                  close();
                  onToggleOpen();
                }}
              />
              {lesson.items.length > 0 && (
                <>
                  <MenuItem
                    icon={<MonitorPlay size={15} strokeWidth={2} />}
                    label="הצגה בכיתה"
                    hint="מסך מלא, עם טיימר וכלי כיתה"
                    onSelect={() => {
                      close();
                      onPresent();
                    }}
                  />
                  <MenuItem
                    icon={<Send size={15} strokeWidth={2} />}
                    label={lesson.publishedCollectionUrl ? "עדכון האוסף בחומר פתוח" : "פרסום כאוסף בחומר פתוח"}
                    hint={lesson.publishedCollectionUrl ? "השיעור כבר פורסם כאוסף" : "כל פריטי השיעור, לפי הסדר"}
                    checked={Boolean(lesson.publishedCollectionUrl)}
                    onSelect={() => {
                      close();
                      onPublishLesson();
                    }}
                  />
                </>
              )}
              <MenuDivider />
              <MenuItem
                icon={<Trash2 size={15} strokeWidth={2} />}
                label="מחיקת השיעור"
                hint={lesson.items.length > 0 ? "הפריטים יישארו אצלך ב\"שלי\"" : "שיעור ריק"}
                danger
                onSelect={() => {
                  close();
                  onDelete();
                }}
              />
            </>
          )}
        </Menu>
      </div>

      <SortableContext items={lesson.items.map((li) => `li-${li.id}`)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-1.5 min-h-6">
          {lesson.items.length === 0 && !dragging && <p className="px-1 text-xs text-muted">גוררים לכאן פריט מהמאגר שלמטה, או מדביקים קישור או תמונה.</p>}
          {sess.has && <SessionDivider n={1} minutes={sess.minutes[0]} />}
          {lesson.items.map((li) => (
            <Fragment key={li.id}>
            {sess.starts.has(li.id) && <SessionDivider n={sess.starts.get(li.id)!} minutes={sess.minutes[sess.starts.get(li.id)! - 1]} onRemove={() => onItemChange(li.id, { sessionBreak: false })} />}
            <ItemRow
              li={li}
              expanded={openItem === li.id}
              onToggle={() => setOpenItem((cur) => (cur === li.id ? null : li.id))}
              onChange={(p) => onItemChange(li.id, p)}
              onDelete={() => onItemDelete(li.id)}
              onPublish={() => onPublish(li)}
              onType={(type) => onItemType(li.itemId, type)}
              onRename={(title) => onItemRename(li.itemId, title)}
              subs={subCounts.members ? { members: subCounts.members, submitted: subCounts.counts[li.id]?.submitted ?? 0, help: subCounts.counts[li.id]?.help ?? 0 } : undefined}
              rating={subCounts.counts[li.id]?.rating}
              onSubs={() => onSubs(li)}
              onPreview={() => onPreview(li)}
              act={li.item.kind === "html" ? { members: subCounts.members, students: actCounts[li.id]?.students ?? 0, percent: actCounts[li.id]?.percent ?? null } : undefined}
              onActivity={() => onActivity(li)}
              onEditHtml={() => onHtml({ itemId: li.itemId })}
            />
            </Fragment>
          ))}
        </div>
      </SortableContext>

      {dragging ? (
        <div className={`rounded-xl border-2 border-dashed py-3 text-center text-sm ${dropTarget ? "border-blue text-blue-dark" : "border-line text-muted"}`}>
          שחררו כאן
        </div>
      ) : (
        <PasteZone onUrls={onAddUrls} busy={busy} compact onImages={onAddImages} onHtml={(html) => onHtml({ lessonId: lesson.id, html })} />
      )}
    </section>
  );
}

/* ---------- המאגר: פריטים מרחפים ("פרפרים") לכל רוחב המסך ---------- */

// היסט וסיבוב קלים לפי המיקום, כדי שהפריטים ייראו מרחפים ולא מסודרים בטבלה.
const FLY_SHIFT = [0, 12, -6, 16, 4, -10, 8];
const FLY_TILT = [-1.4, 1, -0.6, 1.8, -1.8, 0.6, 1.2];

function Butterfly({ card, rank, onPreview, onAdd }: { card: WhCard; rank: number; onPreview?: () => void; onAdd?: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.key, data: { card } });
  const type = typeOf({ kind: card.kind === "os" ? "openstuff" : card.kind === "peer" ? card.itemKind : "link", contentType: card.contentType });
  const TypeIcon = TYPE_ICON[type] ?? FileGeneric;
  // הפופולריים למעלה ומלאים; ככל שיורדים, הפריט שקוף יותר (עד חצי). ריחוף מחזיר אותו למלא.
  const fade = Math.max(0.5, 1 - rank * 0.014);
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`fly group/fly relative w-[10.5rem] shrink-0 cursor-grab ${isDragging ? "!opacity-30" : ""}`}
      style={
        {
          "--fly-y": `${FLY_SHIFT[rank % FLY_SHIFT.length]}px`,
          "--fly-r": `${FLY_TILT[rank % FLY_TILT.length]}deg`,
          "--fly-o": fade,
          animationDelay: `${(rank % 7) * -0.9}s`,
        } as React.CSSProperties
      }
    >
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition group-hover/fly:border-blue group-hover/fly:shadow-lg">
        <div className="relative aspect-[16/10] bg-blue-soft">
          {card.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.imageUrl} alt="" draggable={false} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-blue">
              <TypeIcon size={34} strokeWidth={2} />
            </div>
          )}
        </div>
        <div className="p-2 pt-2.5">
          {card.kind === "peer" && (
            <p className="mb-1 inline-flex max-w-full items-center gap-1 rounded-full bg-blue-soft px-2 py-0.5 text-[0.65rem] font-medium text-blue-dark">
              <UserRoundCheck size={11} strokeWidth={2} />
              <span className="truncate">{card.teacher}</span>
            </p>
          )}
          <p className="text-[0.8rem] font-medium leading-snug line-clamp-2">{card.title}</p>
          {card.tags.length > 0 && <p className="mt-0.5 truncate text-[0.65rem] text-muted">{card.tags.join(" · ")}</p>}
        </div>
      </div>
      {/* data-tip קובע position: relative, ולכן המיקום המוחלט יושב על עטיפה נפרדת. */}
      <span className="absolute -top-2.5 -start-2.5">
        <span
          className="flex h-9 w-9 items-center justify-center rounded-full text-white shadow-md ring-2 ring-white"
          style={{ background: TYPE_COLOR[type] ?? "var(--ink)" }}
          data-tip={type}
        >
          <TypeIcon size={18} strokeWidth={2} />
        </span>
      </span>
      {onAdd && (
        // במסך מגע אין גרירה נוחה למרחק רב: כפתור שמוסיף לשיעור הפעיל. בעכבר הוא מופיע בריחוף.
        <span className="absolute bottom-1.5 end-1.5 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition [@media(hover:hover)]:focus-within:opacity-100 [@media(hover:hover)]:group-hover/fly:opacity-100">
          <button
            type="button"
            className="flex h-9 items-center gap-1 rounded-full bg-blue px-3 text-xs font-bold text-white shadow hover:bg-blue-dark"
            aria-label={`הוספת ${card.title} לשיעור הפעיל`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onAdd}
          >
            <Plus size={14} strokeWidth={2.5} /> לשיעור
          </button>
        </span>
      )}
      {onPreview && (
        <span className="absolute top-1.5 end-1.5 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:transition [@media(hover:hover)]:focus-within:opacity-100 [@media(hover:hover)]:group-hover/fly:opacity-100">
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-ink shadow hover:bg-white hover:text-blue-dark"
          data-tip="תצוגה מקדימה"
          aria-label="תצוגה מקדימה"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onPreview}
        >
          <Info size={15} strokeWidth={2} />
        </button>
        </span>
      )}
    </div>
  );
}

// שלד טעון: אותו מימד כמו פריט אמיתי (תמונה 16/10, שתי שורות, סמל עגול בפינה), בלי ריחוף.
function SkeletonCard({ rank }: { rank: number }) {
  return (
    <div
      aria-hidden="true"
      className="sk-card relative w-[10.5rem] shrink-0"
      style={
        {
          "--fly-y": `${FLY_SHIFT[rank % FLY_SHIFT.length]}px`,
          "--fly-r": `${FLY_TILT[rank % FLY_TILT.length]}deg`,
        } as React.CSSProperties
      }
    >
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        <div className="sk-block aspect-[16/10]" />
        <div className="flex flex-col gap-1.5 p-2 pt-2.5">
          <div className="sk-block h-3 w-11/12 rounded-full" />
          <div className="sk-block h-3 w-7/12 rounded-full" />
        </div>
      </div>
      <span className="absolute -top-2.5 -start-2.5">
        <span className="sk-block block h-9 w-9 rounded-full ring-2 ring-white" />
      </span>
    </div>
  );
}

type OsResponse = {
  total: number;
  cards: Array<{ id: number; url: string; title: string; imageUrl: string | null; classes: string[]; subjects: string[]; category: string | null }>;
};
function toOsCards(data: OsResponse): WhCard[] {
  return data.cards.map((c) => ({
    kind: "os",
    key: `wh-os-${c.id}`,
    postId: c.id,
    url: c.url,
    title: c.title,
    imageUrl: c.imageUrl,
    contentType: c.category,
    tags: [...c.classes.slice(0, 3).map((x) => `כיתה ${x}`), ...c.subjects.slice(0, 1)],
  }));
}
const mergeCards = (prev: WhCard[], next: WhCard[]) => [...prev, ...next.filter((c) => !prev.some((p) => p.key === c.key))];

// שכבות הטעינה של המאגר, לפי הסדר: כל שכבה נטענת עד הסוף, ואז ממשיכים לבאה.
type Tier = { label: string; query: Record<string, string>; source?: "following" };

type PeerResponse = {
  total: number;
  cards: Array<{ id: number; url: string; title: string; imageUrl: string | null; kind: string; contentType: string | null; teacher: string; lessonTitle: string }>;
};
function toPeerCards(data: PeerResponse): WhCard[] {
  return data.cards.map((c) => ({
    kind: "peer",
    key: `wh-peer-${c.id}`,
    itemId: c.id,
    itemKind: c.kind,
    url: c.url,
    title: c.title,
    imageUrl: c.imageUrl,
    contentType: c.contentType,
    teacher: c.teacher,
    tags: c.lessonTitle ? [c.lessonTitle] : [],
  }));
}

// אזור "לא קשור": גוררים אליו פריט מההצעות כדי ללמד את החיפוש שהוא לא שייך להקשר הזה. בלי סמל על כל כרטיס.
function UnrelatedZone({ context, onFlagged }: { context: string; onFlagged: (postId: number, title: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: "unrelated-zone" });
  const [dragging, setDragging] = useState(false);
  useDndMonitor({
    onDragStart: (e) => setDragging(String(e.active.id).startsWith("wh-os-")),
    onDragCancel: () => setDragging(false),
    onDragEnd: (e) => {
      setDragging(false);
      if (e.over?.id !== "unrelated-zone") return;
      const card = (e.active.data.current as { card?: WhCard } | undefined)?.card;
      if (!card || card.kind !== "os" || !context) return;
      onFlagged(card.postId, card.title);
      api("/api/warehouse/flag", "POST", { postId: card.postId, context }).catch(() => {});
    },
  });
  return (
    <div
      ref={setNodeRef}
      data-tip="גוררים לכאן פריט שלא קשור למה שחיפשתם, והוא לא יוצע שוב בחיפוש דומה"
      aria-label="לא קשור: גוררים לכאן פריט שלא קשור לחיפוש"
      className={`flex items-center justify-center gap-2 rounded-full border-2 border-dashed transition-all ${
        isOver
          ? "h-14 border-coral bg-coral/10 text-coral"
          : dragging
            ? "h-14 border-coral/60 bg-white text-coral"
            : "h-10 border-line text-muted"
      }`}
    >
      <MapPinXInside size={dragging ? 24 : 20} strokeWidth={2} aria-hidden />
      {dragging && <span className="text-xs font-medium">לא קשור</span>}
    </div>
  );
}

function Warehouse({
  groupId,
  usedUrls,
  refreshKey,
  autoQuery,
  autoKey,
  topicName,
  onItemsChanged,
  onAddToLesson,
}: {
  groupId: number;
  usedUrls: Set<string>;
  refreshKey: number;
  autoQuery: string;
  autoKey: number | null;
  topicName: string;
  onItemsChanged: () => void;
  onAddToLesson: (card: WhCard) => void;
}) {
  const [tab, setTab] = useState<"os" | "mine">("os");
  const [manualQ, setManualQ] = useState("");
  // שם השיעור הפעיל משמש כחיפוש, עד שהמורה מקלידה בעצמה או מסירה אותו. מתאפס במעבר לשיעור אחר.
  const [autoOff, setAutoOff] = useState<number | null>(null);
  const autoActive = autoQuery !== "" && autoOff !== autoKey && manualQ.trim() === "";
  // סינון לפי כיתה וסינון לפי תחום: אפשר לשחרר כל אחד לבד. שניהם משוחררים = כל המאגר.
  const [relaxClass, setRelaxClass] = useState(false);
  const [relaxSubject, setRelaxSubject] = useState(false);
  const all = relaxClass && relaxSubject;
  const typed = manualQ.trim();
  // ההקשר של החיפוש הנוכחי, לסימון "לא קשור": מה שהוקלד, או שם השיעור והנושא.
  const flagContext = typed || `${autoActive ? autoQuery : ""} ${topicName}`.trim();
  const [hiddenPosts, setHiddenPosts] = useState<Set<number>>(new Set());
  const [flagNote, setFlagNote] = useState<{ postId: number; title: string; context: string } | null>(null);
  // פריט מההצעות שנגרר אל שיעור או לקישורים הכלליים: סימן שהוא מתאים להקשר הזה, והוא יעלה בהצעות דומות.
  useDndMonitor({
    onDragEnd: (e) => {
      const over = e.over ? String(e.over.id) : "";
      if (!over || over === "unrelated-zone" || !flagContext) return;
      const card = (e.active.data.current as { card?: WhCard } | undefined)?.card;
      if (card?.kind !== "os") return;
      api("/api/warehouse/pick", "POST", { postId: card.postId, context: flagContext }).catch(() => {});
    },
  });

  // חיפוש שהוקלד: רק התוצאות שלו. לפי שם השיעור: קודם מה שקשור לשיעור ולנושא, ורק אחריו שאר הכיתה והתחום.
  const tiers: Tier[] = useMemo(() => {
    const scope: Record<string, string> = all
      ? { all: "1" }
      : { ...(relaxClass ? { noClass: "1" } : {}), ...(relaxSubject ? { noSubject: "1" } : {}) };
    // המלצות לפי בחירות קודמות של מורים בהקשר דומה: ראשונות, בלי סינון כיתה ותחום.
    const boost = (q: string): Tier => ({ label: "מתאימים לפי בחירות של מורים", query: { boost: "1", q, topic: topicName } });
    if (typed) return [boost(typed), { label: "", query: { ...scope, q: typed } }];
    // ראשונים: פריטים מרצפים משותפים של מורים שאני עוקבת אחריהם (לפי ההיקף שבחרתי לכל אחת), גם מה שאינו במאגר הרשמי.
    const peers: Tier = { label: "ממורים שאת עוקבת אחריהם", source: "following", query: { q: autoActive ? autoQuery : "", topic: topicName } };
    if (!autoActive) return [peers, ...(topicName ? [boost("")] : []), { label: "מהכיתה ומהתחום", query: scope }];
    const related = { related: "1", q: autoQuery, topic: topicName };
    return [
      peers,
      boost(autoQuery),
      { label: `קשורים לשיעור "${autoQuery}"`, query: { ...scope, ...related } },
      ...(all ? [] : [{ label: "קשורים, מכיתות ומתחומים אחרים", query: { all: "1", ...related } }]),
      { label: all ? "עוד מהמאגר" : "עוד מהכיתה ומהתחום", query: scope },
    ];
  }, [typed, autoActive, autoQuery, topicName, all, relaxClass, relaxSubject]);
  const tiersKey = JSON.stringify(tiers);

  const [lists, setLists] = useState<WhCard[][]>([]);
  const [totals, setTotals] = useState<number[]>([]);
  const [cursor, setCursor] = useState({ tier: 0, page: 1 });
  const [loadedFor, setLoadedFor] = useState("");
  const [osLoading, setOsLoading] = useState(false);
  const [osError, setOsError] = useState("");
  const [mine, setMine] = useState<WhCard[]>([]);
  const [pasteBusy, setPasteBusy] = useState(false);
  const [preview, setPreview] = useState<{ postId: number; title: string } | null>(null);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const listsRef = useRef<WhCard[][]>([]);
  useEffect(() => {
    listsRef.current = lists;
  }, [lists]);

  // חיפוש חדש (או שינוי ברצף) מתחיל מהשכבה הראשונה.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCursor({ tier: 0, page: 1 });
  }, [tiersKey, refreshKey]);

  useEffect(() => {
    if (tab !== "os") return;
    const tier = tiers[cursor.tier];
    if (!tier) return;
    // תשובה של חיפוש ישן לא רשאית לדרוס חיפוש חדש.
    let stale = false;
    const first = cursor.tier === 0 && cursor.page === 1;
    const handle = setTimeout(
      async () => {
        setOsLoading(true);
        setOsError("");
        try {
          const params = new URLSearchParams({ group: String(groupId), page: String(cursor.page), ...tier.query });
          const fromPeers = tier.source === "following";
          const data = (await api(`/api/warehouse/${fromPeers ? "following" : "openstuff"}?${params}`, "GET")) as OsResponse | PeerResponse;
          if (stale) return;
          const cards = fromPeers ? toPeerCards(data as PeerResponse) : toOsCards(data as OsResponse);
          setLists((prev) => {
            const next = first ? [] : prev.slice(0, cursor.tier + 1);
            next[cursor.tier] = cursor.page === 1 ? cards : mergeCards(next[cursor.tier] ?? [], cards);
            return next;
          });
          setTotals((prev) => {
            const next = first ? [] : prev.slice(0, cursor.tier + 1);
            next[cursor.tier] = data.total;
            return next;
          });
          setLoadedFor(`${tiersKey}|${cursor.tier}|${cursor.page}`);
          // שכבה שהסתיימה עם מעט פריטים ממשיכה מעצמה לשכבה הבאה, כדי שהמסך לא יישאר ריק.
          const before = first ? 0 : listsRef.current.slice(0, cursor.tier).reduce((sum, l) => sum + (l?.length ?? 0), 0);
          // ההמלצות מעמיתות מגיעות בעמוד אחד.
          const tierEnded = fromPeers || cards.length === 0 || cursor.page * 24 >= data.total;
          if (tierEnded && cursor.tier < tiers.length - 1 && before + data.total < 14) setCursor({ tier: cursor.tier + 1, page: 1 });
        } catch (e) {
          if (!stale) setOsError(e instanceof Error ? e.message : "שגיאה");
        } finally {
          if (!stale) setOsLoading(false);
        }
      },
      first && typed ? 350 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(handle);
    };
    // tiers נגזר מ-tiersKey; refreshKey טוען מחדש אחרי הוספה או הסרה של פריט ברצף.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, tiersKey, cursor, groupId, refreshKey]);

  useEffect(() => {
    if (tab !== "mine") return;
    api("/api/items", "GET")
      .then((data: { items: Array<Item & { placed: number }> }) =>
        setMine(
          data.items.map((i) => ({
            kind: "item" as const,
            key: `wh-it-${i.id}`,
            itemId: i.id,
            url: i.url,
            title: i.title,
            imageUrl: i.imageUrl,
            contentType: i.contentType,
            tags: itemTags(i),
            placed: i.placed,
          })),
        ),
      )
      .catch(() => setMine([]));
  }, [tab, refreshKey]);

  async function pasteToWarehouse(urls: string[]) {
    setPasteBusy(true);
    try {
      for (const part of chunk(urls)) {
        await api("/api/items", "POST", { urls: part });
      }
      onItemsChanged();
    } finally {
      setPasteBusy(false);
    }
  }

  // מה שכבר ברצף לא מוצג כאן בכלל (השרת מדלג עליו, וזו רשת ביטחון עד לטעינה הבאה).
  // פריט שהופיע בשכבה קודמת לא חוזר בשכבה שאחריה.
  const seen = new Set<string>();
  const sections = tiers.map((tier, i) => {
    const cards = (lists[i] ?? []).filter((c) => !usedUrls.has(c.url) && !seen.has(c.key) && !(c.kind === "os" && hiddenPosts.has(c.postId)));
    cards.forEach((c) => seen.add(c.key));
    return { label: tier.label, cards };
  });
  const shownCount = sections.reduce((sum, s) => sum + s.cards.length, 0);
  const mineFresh = mine.filter((c) => !usedUrls.has(c.url));

  const settled = loadedFor === `${tiersKey}|${cursor.tier}|${cursor.page}` && !osLoading;
  const tierDone = settled && (lists[cursor.tier]?.length ?? 0) >= (totals[cursor.tier] ?? 0);
  const hasMore = settled && !osError && (!tierDone || cursor.tier < tiers.length - 1);

  const loadMore = useCallback(() => {
    setCursor((c) => (tierDone ? { tier: c.tier + 1, page: 1 } : { tier: c.tier, page: c.page + 1 }));
  }, [tierDone]);

  // גלילה עד סוף הרשימה טוענת את ההמשך.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || tab !== "os") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadMore(), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore, tab]);

  const relatedIdx = tiers.findIndex((t) => t.query.related === "1" && t.query.all !== "1");
  const relatedEmpty = autoActive && !typed && settled && relatedIdx >= 0 && cursor.tier > relatedIdx && sections[relatedIdx].cards.length === 0;
  let rank = 0;

  return (
    <section id="warehouse" className="mx-auto mt-0 flex max-w-[110rem] flex-col gap-4 p-2 md:flex-row md:items-start md:gap-6 md:p-3">
      <div className="flex w-full flex-col gap-2 md:sticky md:top-4 md:w-60 md:shrink-0">
        <h2 className="text-lg font-extrabold" data-tip="גוררים פריט מכאן אל שיעור. הפופולריים ביותר מוצגים ראשונים">
          מהמאגר
        </h2>
        <p className="text-sm leading-snug text-muted">גוררים פריט אל שיעור למעלה. הפופולריים ראשונים.</p>
        <div className="flex gap-1 rounded-full bg-white border border-line p-1">
          {(
            [
              ["os", "מחומר פתוח"],
              ["mine", "שלי"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 rounded-full py-1.5 text-sm font-medium transition ${tab === key ? "bg-blue-soft text-blue-dark" : "text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "os" ? (
          <>
            <input className="field !py-1.5 text-sm" placeholder="חיפוש בחומר פתוח" value={manualQ} onChange={(e) => setManualQ(e.target.value)} />
            {autoActive && (
              <div className="flex items-center gap-1.5 rounded-full bg-blue-soft text-blue-dark text-xs ps-3 pe-1 py-1">
                <span className="truncate">לפי שם השיעור: {autoQuery}</span>
                <button
                  className="btn-icon !p-1 ms-auto shrink-0"
                  data-tip="הצגת כל הכיתה והתחום"
                  aria-label="הסרת הסינון לפי שם השיעור"
                  onClick={() => setAutoOff(autoKey)}
                >
                  <X size={14} strokeWidth={2} />
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-1 text-xs">
              {(
                [
                  [relaxClass, setRelaxClass, "לפי הכיתה", "כבוי: מוצגים פריטים מכל הכיתות"],
                  [relaxSubject, setRelaxSubject, "לפי התחום", "כבוי: מוצגים פריטים מכל תחומי הדעת"],
                ] as const
              ).map(([relaxed, set, label, offTip]) => (
                <button
                  key={label}
                  onClick={() => set(!relaxed)}
                  aria-pressed={!relaxed}
                  data-tip={relaxed ? offTip : "פעיל: מוצגים רק פריטים שמתאימים לקבוצה. לחיצה משחררת את הסינון"}
                  className={`rounded-full border px-3 py-1 transition ${!relaxed ? "bg-blue-soft border-blue text-blue-dark" : "border-line bg-white text-muted line-through"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <UnrelatedZone
              context={flagContext}
              onFlagged={(postId, title) => {
                setHiddenPosts((prev) => new Set(prev).add(postId));
                setFlagNote({ postId, title, context: flagContext });
              }}
            />
            {flagNote && (
              <div className="flex items-center gap-1.5 rounded-2xl bg-white border border-line text-xs ps-3 pe-1 py-1" role="status">
                <span className="truncate">הוסתר: {flagNote.title}</span>
                <button
                  className="btn-icon !px-2 !py-1 ms-auto shrink-0 text-blue-dark"
                  onClick={() => {
                    const n = flagNote;
                    setFlagNote(null);
                    setHiddenPosts((prev) => {
                      const next = new Set(prev);
                      next.delete(n.postId);
                      return next;
                    });
                    api("/api/warehouse/flag", "DELETE", { postId: n.postId, context: n.context }).catch(() => {});
                  }}
                >
                  ביטול
                </button>
              </div>
            )}
          </>
        ) : (
          <PasteZone onUrls={pasteToWarehouse} busy={pasteBusy} compact />
        )}
      </div>

      <div className="min-w-0 flex-1">
        {tab === "os" ? (
          <>
            {relatedEmpty && (
              <p className="px-3 pt-1 text-sm text-muted">
                לא נמצאו במאגר פריטים חדשים שקשורים לשיעור &quot;{autoQuery}&quot;. מה שכבר ברצף לא מוצג כאן.
              </p>
            )}
            {sections.map(
              (s, i) =>
                s.cards.length > 0 && (
                  <div key={i}>
                    {s.label && <p className="px-3 pt-4 text-sm font-medium text-muted">{s.label}</p>}
                    <div className="flex flex-wrap justify-center gap-x-3 gap-y-6 px-1 pt-1 pb-2 sm:justify-start sm:gap-x-5 sm:gap-y-7 sm:px-3">
                      {s.cards.map((c) => (
                        <Butterfly
                          key={c.key}
                          card={c}
                          rank={rank++}
                          onPreview={c.kind === "os" ? () => setPreview({ postId: c.postId, title: c.title }) : undefined}
                          onAdd={() => onAddToLesson(c)}
                        />
                      ))}
                    </div>
                  </div>
                ),
            )}
            {osError && <p className="px-3 text-coral text-sm">{osError}</p>}
            {(osLoading || !settled) && !osError && (
              <>
                <span role="status" className="sr-only">
                  טוענים…
                </span>
                <div className="flex flex-wrap gap-x-5 gap-y-7 px-3 pt-4 pb-2" aria-hidden="true">
                  {Array.from({ length: shownCount === 0 ? 12 : 6 }, (_, i) => (
                    <SkeletonCard key={i} rank={i} />
                  ))}
                </div>
              </>
            )}
            {settled && !osError && !hasMore && shownCount === 0 && (
              <div className="py-8 flex flex-col items-center gap-2 text-center">
                <p className="text-muted text-sm">לא נמצאו פריטים חדשים</p>
                {!all && (
                  <button
                    className="btn btn-ghost !py-1 text-xs"
                    onClick={() => {
                      setRelaxClass(true);
                      setRelaxSubject(true);
                    }}
                  >
                    חיפוש בכל המאגר
                  </button>
                )}
              </div>
            )}
            <div ref={sentinel} className="h-px" />
            {hasMore && (
              <div className="flex justify-center pt-3">
                <button className="btn btn-ghost" onClick={loadMore}>
                  עוד
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-5 gap-y-7 px-3 pt-4 pb-2">
              {mineFresh.map((c, i) => (
                <Butterfly key={c.key} card={c} rank={i} onAdd={() => onAddToLesson(c)} />
              ))}
            </div>
            {mineFresh.length === 0 && (
              <p className="text-muted text-sm text-center py-8">
                {mine.length === 0 ? "הדביקו קישורים כדי לצבור כאן פריטים" : "כל הפריטים שלך כבר נמצאים ברצף הזה"}
              </p>
            )}
          </>
        )}
      </div>
      {preview && <PreviewDialog postId={preview.postId} fallbackTitle={preview.title} onClose={() => setPreview(null)} />}
    </section>
  );
}

/* ---------- הלוח ---------- */

/* ---------- קישורים כלליים ---------- */

// קישור כללי הוא גם פריט שאפשר לגרור אל שיעור מסוים.
function CrossCard({
  c,
  topicColor,
  currentTopicId,
  onRemove,
  onToggleScope,
  onToggleUnit,
}: {
  c: CrossItem;
  topicColor: string;
  currentTopicId: number | null;
  onRemove: (id: number) => void;
  onToggleScope: (c: CrossItem) => void;
  onToggleUnit: (c: CrossItem) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `cr-${c.id}` });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`bg-white border border-line rounded-xl p-2 flex gap-2.5 items-center cursor-grab touch-none hover:border-blue transition ${isDragging ? "opacity-40" : ""}`}
    >
      <Thumb item={c.item} size={40} />
      <span className="flex-1 min-w-0 text-sm font-medium line-clamp-2">{c.item.title}</span>
      {/* מצבים מוצגים רק כשהם פעילים; הפעולות בתפריט אחד. */}
      {c.duration === "unit" && (
        <span className="shrink-0 text-orange" data-tip="יחידה ארוכה, נפרשת על כמה מפגשים">
          <DurationIcon kind="unit" size={15} />
        </span>
      )}
      {c.topicId !== null && <span className="block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: topicColor }} data-tip="משויך לנושא הנוכחי בלבד" />}
      <Menu ariaLabel="פעולות הקישור" tip="עוד" button={<MoreHorizontal size={16} strokeWidth={2} />} width={240}>
        {(close) => (
          <>
            <MenuItem icon={<ExternalLink size={15} strokeWidth={2} />} label="פתיחה בחלון חדש" href={c.item.url} onSelect={close} />
            <MenuItem
              icon={<DurationIcon kind="unit" size={15} />}
              label="יחידה ארוכה"
              hint="נפרשת על כמה מפגשים"
              checked={c.duration === "unit"}
              onSelect={() => {
                close();
                onToggleUnit(c);
              }}
            />
            <MenuItem
              icon={<Layers size={15} strokeWidth={2} />}
              label="מוצג בכל הנושאים"
              hint={c.topicId === null ? "לחיצה תשייך לנושא הנוכחי בלבד" : "כרגע משויך לנושא הנוכחי בלבד"}
              checked={c.topicId === null}
              disabled={currentTopicId === null}
              onSelect={() => {
                close();
                onToggleScope(c);
              }}
            />
            <MenuDivider />
            <MenuItem
              icon={<X size={15} strokeWidth={2} />}
              label="הסרה"
              danger
              onSelect={() => {
                close();
                onRemove(c.id);
              }}
            />
          </>
        )}
      </Menu>
    </div>
  );
}

function CrossSection({
  open,
  onToggle,
  items,
  topicColor,
  dragging,
  isOver,
  busy,
  currentTopicId,
  onAddUrls,
  onRemove,
  onToggleScope,
  onToggleUnit,
}: {
  open: boolean;
  onToggle: () => void;
  items: CrossItem[];
  topicColor: string;
  dragging: boolean;
  isOver: boolean;
  busy: boolean;
  currentTopicId: number | null;
  onAddUrls: (urls: string[]) => void;
  onRemove: (id: number) => void;
  onToggleScope: (c: CrossItem) => void;
  onToggleUnit: (c: CrossItem) => void;
}) {
  const { setNodeRef } = useDroppable({ id: "cross-zone" });
  return (
    <section
      ref={setNodeRef}
      className={`w-full rounded-3xl border p-3.5 transition-all lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:shrink-0 lg:self-start lg:overflow-y-auto no-scrollbar ${open ? "lg:w-[19rem]" : "lg:w-auto"} ${
        isOver ? "border-blue bg-blue-soft ring-4 ring-blue/20" : dragging ? "border-blue/50 border-dashed bg-white/70" : "border-line bg-white/60"
      }`}
    >
      <button className="flex w-full items-center gap-2 text-start" onClick={onToggle} aria-expanded={open}>
        <h2 className="text-lg font-bold" data-tip="קישורים שעדיין לא שייכים לשיעור: מדביקים כאן הרבה בבת אחת וגוררים לשיעורים. אפשר גם לשמור כאן דברים כלליים כמו תכנון יחידה או בוחן קבוע">
          קישורים כלליים
        </h2>
        <span className="rounded-full bg-blue-soft text-blue-dark text-xs font-medium px-2.5 py-0.5 tabular-nums">{items.length}</span>
        <span className="ms-auto text-muted">{open ? <ChevronUp size={18} strokeWidth={2} /> : <ChevronDown size={18} strokeWidth={2} />}</span>
      </button>
      {dragging && <p className="mt-1 text-xs text-blue-dark">שחררו כאן כדי להפוך לקישור כללי</p>}

      {open && (
        <div className="mt-3 flex flex-col gap-2">
          {items.map((c) => (
            <CrossCard
              key={c.id}
              c={c}
              topicColor={topicColor}
              currentTopicId={currentTopicId}
              onRemove={onRemove}
              onToggleScope={onToggleScope}
              onToggleUnit={onToggleUnit}
            />
          ))}
          <PasteZone onUrls={onAddUrls} busy={busy} compact />
        </div>
      )}
    </section>
  );
}

/* ---------- הלוח ---------- */

type DragKind = "item" | "lesson" | null;

export default function Board({ groupId }: { groupId: number }) {
  const dialog = useDialog();
  const [data, setData] = useState<BoardData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeLesson, setActiveLesson] = useState<number | null>(null);
  // תצוגה מרווחת של שיעור אחד (מחליפה את שורת העמודות, והמאגר נשאר למטה).
  const [expandedLesson, setExpandedLesson] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [presenting, setPresenting] = useState<number | null>(null);
  const [subCounts, setSubCounts] = useState<SubCounts>({ members: 0, counts: {} });
  const [subsFor, setSubsFor] = useState<LessonItem | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [previewFor, setPreviewFor] = useState<LessonItem | null>(null);
  const [actCounts, setActCounts] = useState<ActCounts>({});
  const [activityFor, setActivityFor] = useState<LessonItem | null>(null);
  const [htmlFor, setHtmlFor] = useState<HtmlTarget | null>(null);
  const [crossOpen, setCrossOpen] = useState(false);
  const [warehouseKey, setWarehouseKey] = useState(0);
  const [dragCard, setDragCard] = useState<{ title: string; imageUrl: string | null; kind: string } | null>(null);
  const [dragKind, setDragKind] = useState<DragKind>(null);
  const [dragFromCross, setDragFromCross] = useState(false);
  const [overLesson, setOverLesson] = useState<number | null>(null);
  const [overCross, setOverCross] = useState(false);
  const [titleDrafts, setTitleDrafts] = useState<Record<number, string>>({});
  const [publishFor, setPublishFor] = useState<LessonItem | null>(null);
  const [publishLessonFor, setPublishLessonFor] = useState<Lesson | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [terms, setTerms] = useState<Terms>({ classes: [], subjects: [], categories: [] });
  const [notice, setNotice] = useState("");
  // פריט שהגיע מחומר פתוח ("להוסיף לרצף"): צמוד לעכבר עד שמניחים אותו על שיעור.
  const [placing, setPlacing] = useState<PlacingItem | null>(null);
  const activeRef = useRef<number | null>(null);
  // הכרטיס שנגרר מהמאגר. נשמר בנפרד, כי אם המאגר נטען מחדש באמצע הגרירה הכרטיס נעלם מה-DOM ו-dnd-kit מאבד את הנתונים שלו.
  const draggedCard = useRef<WhCard | null>(null);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(""), 7000);
    return () => clearTimeout(t);
  }, [error]);
  // עכבר: גרירה אחרי 6 פיקסלים. מגע: לחיצה ארוכה, כדי שגלילה באצבע לא תהפוך לגרירה.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  // גרירת שיעור רואה רק שיעורים ונושאים; גרירת פריט רואה רק שיעורים (כיעד), פריטים ואזור הרוחביים.
  // אזורים גדולים (הרוחביים, פסי הנושאים) נקבעים לפי מיקום העכבר ולא לפי קרבת פינות, אחרת הם אף פעם לא "מנצחים".
  const collision: CollisionDetection = useCallback((args) => {
    const activeId = String(args.active.id);
    const isLesson = activeId.startsWith("ls-");
    const eligible = args.droppableContainers.filter((c) => {
      const id = String(c.id);
      return isLesson ? id.startsWith("ls-") || id.startsWith("topic-") : !id.startsWith("ls-") && !id.startsWith("topic-");
    });
    const isZone = (id: string) => id === "cross-zone" || id === "unrelated-zone" || id.startsWith("topic-");
    const zone = pointerWithin({ ...args, droppableContainers: eligible }).find((c) => isZone(String(c.id)));
    if (zone) return [zone];
    return closestCorners({ ...args, droppableContainers: eligible.filter((c) => !isZone(String(c.id))) });
  }, []);

  const firstLessonOf = (board: BoardData, topicId: number | null) =>
    board.lessons.find((l) => l.topicId === topicId)?.id ?? null;

  const load = useCallback(async () => {
    try {
      const board = (await api(`/api/groups/${groupId}/board`, "GET")) as BoardData;
      setData(board);
      // מוני ההגשות הם תוספת: כשל בטעינה שלהם לא מפריע ללוח.
      api(`/api/groups/${groupId}/submission-counts`, "GET")
        .then((c: SubCounts) => setSubCounts(c))
        .catch(() => {});
      if (board.lessons.some((l) => l.items.some((li) => li.item.kind === "html"))) {
        api(`/api/groups/${groupId}/activity-counts`, "GET")
          .then((c: { counts: ActCounts }) => setActCounts(c.counts))
          .catch(() => {});
      }
      const topicId = board.sequence.currentTopicId;
      setActiveLesson((cur) =>
        cur != null && board.lessons.some((l) => l.id === cur && l.topicId === topicId) ? cur : firstLessonOf(board, topicId),
      );
    } catch (e) {
      if (e instanceof Error && e.message === "נדרשת התחברות") {
        window.location.href = "/";
        return;
      }
      setError("לא הצלחנו לטעון את הרצף");
    }
  }, [groupId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    activeRef.current = activeLesson;
  }, [activeLesson]);

  useEffect(() => {
    // הרשימות של חומר פתוח (כיתות, תחומים, קטגוריות) לחלון הפרסום ולהגדרות הקבוצה.
    api("/api/taxonomies", "GET")
      .then((t: Terms) => setTerms(t))
      .catch(() => {});
  }, []);

  const bumpWarehouse = () => setWarehouseKey((k) => k + 1);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const url = p.get("add") ?? "";
    if (!/^https?:\/\//i.test(url) || url.length > 1500) return;
    let image: string | null = null;
    try {
      const u = new URL(p.get("i") ?? "");
      if (u.protocol === "https:" && (u.hostname === "openstuff.co.il" || u.hostname.endsWith(".openstuff.co.il"))) image = u.href;
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlacing({ url, title: (p.get("t") ?? "").slice(0, 200) || url, image });
    setExpandedLesson(null);
    // הכתובת מתנקה, כדי שרענון העמוד לא יוסיף את הפריט שוב.
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function placePending(lessonId: number) {
    if (!placing || busy) return;
    const lesson = data?.lessons.find((l) => l.id === lessonId);
    setBusy(true);
    setError("");
    try {
      await api(`/api/lessons/${lessonId}/links`, "POST", { urls: [placing.url] });
      setPlacing(null);
      setActiveLesson(lessonId);
      setNotice(`נוסף לשיעור "${lesson?.title ?? ""}"`);
      setTimeout(() => setNotice(""), 3500);
      await load();
      bumpWarehouse();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ההוספה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  const addUrls = useCallback(
    async (lessonId: number, urls: string[], index?: number) => {
      setBusy(true);
      setError("");
      try {
        const parts = chunk(urls);
        for (let i = 0; i < parts.length; i++) {
          await api(`/api/lessons/${lessonId}/links`, "POST", { urls: parts[i], index: index === undefined ? undefined : index + i * URL_CHUNK });
        }
        await load();
        setWarehouseKey((k) => k + 1);
      } catch (e) {
        setError(e instanceof Error ? e.message : "שגיאה");
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  // תמונות שהודבקו או נגררו: כל אחת נשמרת והופכת לפריט בשיעור.
  const addImages = useCallback(
    async (lessonId: number, files: File[]) => {
      setBusy(true);
      setError("");
      try {
        for (const file of files) {
          const dataUrl = await imageFileToDataUrl(file);
          await api(`/api/lessons/${lessonId}/images`, "POST", { dataUrl, name: file.name });
        }
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "העלאת התמונה נכשלה");
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const target = activeRef.current;
      // תמונה מהלוח (צילום מסך, העתקת תמונה) נכנסת לשיעור הפעיל.
      const images = imageFiles(e.clipboardData?.files);
      if (images.length && target) {
        e.preventDefault();
        addImages(target, images);
        return;
      }
      const pasted = e.clipboardData?.getData("text") ?? "";
      // קוד HTML שלם (מקנבס של בינה) נפתח בחלון ההדבקה של השיעור הפעיל.
      if (target && looksLikeHtml(pasted)) {
        e.preventDefault();
        setHtmlFor({ lessonId: target, html: pasted });
        return;
      }
      const urls = extractUrls(pasted);
      if (urls.length && target) {
        e.preventDefault();
        addUrls(target, urls);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addUrls, addImages]);

  const currentTopicId = data?.sequence.currentTopicId ?? null;
  const visibleLessons = data ? data.lessons.filter((l) => l.topicId === currentTopicId) : [];

  // הוספה בהקשה (במקום גרירה, במיוחד במובייל): הפריט נכנס לסוף השיעור הפעיל, או לראשון בנושא.
  async function addCardToActiveLesson(card: WhCard) {
    const lesson = visibleLessons.find((l) => l.id === activeLesson) ?? visibleLessons[0];
    if (!lesson) return setError("קודם מוסיפים שיעור לנושא");
    setBusy(true);
    try {
      if (card.kind === "os") await api(`/api/lessons/${lesson.id}/links`, "POST", { urls: [card.url] });
      else if (card.kind === "peer") await api("/api/items/copy", "POST", { sourceItemId: card.itemId, lessonId: lesson.id });
      else await api(`/api/lessons/${lesson.id}/items`, "POST", { itemId: card.itemId });
      setActiveLesson(lesson.id);
      setNotice(`נוסף לשיעור "${lesson.title}"`);
      setTimeout(() => setNotice(""), 3500);
      await load();
      bumpWarehouse();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ההוספה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  function locate(overId: string): { lessonId: number; index: number } | null {
    if (!data) return null;
    if (overId.startsWith("lesson-")) {
      const lessonId = Number(overId.slice(7));
      return { lessonId, index: data.lessons.find((l) => l.id === lessonId)?.items.length ?? 0 };
    }
    if (overId.startsWith("li-")) {
      const overLi = Number(overId.slice(3));
      const lesson = data.lessons.find((l) => l.items.some((x) => x.id === overLi));
      if (!lesson) return null;
      return { lessonId: lesson.id, index: lesson.items.findIndex((x) => x.id === overLi) };
    }
    return null;
  }

  function onDragStart(e: DragStartEvent) {
    const id = String(e.active.id);
    if (id.startsWith("wh-")) {
      const card = (e.active.data.current as { card: WhCard }).card;
      draggedCard.current = card;
      setDragKind("item");
      setDragCard({ title: card.title, imageUrl: card.imageUrl, kind: card.kind === "os" ? "openstuff" : card.kind === "peer" ? card.itemKind : "link" });
    } else if (id.startsWith("li-") && data) {
      const li = data.lessons.flatMap((l) => l.items).find((x) => x.id === Number(id.slice(3)));
      setDragKind("item");
      if (li) setDragCard({ title: li.item.title, imageUrl: li.item.imageUrl, kind: li.item.kind });
    } else if (id.startsWith("ls-") && data) {
      const lesson = data.lessons.find((l) => l.id === Number(id.slice(3)));
      setDragKind("lesson");
      if (lesson) setDragCard({ title: lesson.title, imageUrl: null, kind: "lesson" });
    } else if (id.startsWith("cr-") && data) {
      const cross = data.crossItems.find((c) => c.id === Number(id.slice(3)));
      setDragKind("item");
      setDragFromCross(true);
      if (cross) setDragCard({ title: cross.item.title, imageUrl: cross.item.imageUrl, kind: cross.item.kind });
    }
  }

  function onDragOver(e: DragOverEvent) {
    const id = e.over ? String(e.over.id) : "";
    setOverCross(id === "cross-zone");
    setOverLesson(id ? (locate(id)?.lessonId ?? null) : null);
  }

  function resetDrag() {
    draggedCard.current = null;
    setDragCard(null);
    setDragKind(null);
    setDragFromCross(false);
    setOverLesson(null);
    setOverCross(false);
  }

  async function onDragEnd(e: DragEndEvent) {
    // resetDrag מאפס את הכרטיס השמור, ולכן קוראים אותו קודם.
    const dragged = draggedCard.current;
    resetDrag();
    draggedCard.current = dragged;
    if (!data || !e.over) {
      draggedCard.current = null;
      return;
    }
    const activeId = String(e.active.id);
    const overId = String(e.over.id);
    if (activeId === overId) return;
    // "לא קשור" מטופל באזור עצמו (UnrelatedZone), כאן רק לא עושים כלום.
    if (overId === "unrelated-zone") {
      draggedCard.current = null;
      return;
    }

    // סדר שיעורים, או העברת שיעור לנושא אחר.
    if (activeId.startsWith("ls-")) {
      const lessonId = Number(activeId.slice(3));
      try {
        if (overId.startsWith("topic-")) {
          await api(`/api/lessons/${lessonId}`, "PATCH", { topicId: Number(overId.slice(6)) });
        } else if (overId.startsWith("ls-")) {
          const index = visibleLessons.findIndex((l) => l.id === Number(overId.slice(3)));
          if (index >= 0) await api(`/api/lessons/${lessonId}`, "PATCH", { index });
        }
      } catch {
        setError("הזזת השיעור נכשלה");
      }
      await load();
      return;
    }

    // קישור כללי שנגרר אל שיעור: עובר לשיעור, במקום שבו שוחרר.
    if (activeId.startsWith("cr-")) {
      const dest = locate(overId);
      if (!dest) return;
      setActiveLesson(dest.lessonId);
      try {
        await api(`/api/cross/${Number(activeId.slice(3))}/to-lesson`, "POST", { lessonId: dest.lessonId, index: dest.index });
      } catch (err) {
        setError(err instanceof Error ? err.message : "ההעברה נכשלה");
      }
      await load();
      return;
    }

    // שחרור על הקישורים הכלליים: הופך את הפריט לקישור כללי (פריט משיעור עובר, מהמחסן מתווסף).
    if (overId === "cross-zone") {
      setBusy(true);
      try {
        if (activeId.startsWith("li-")) {
          await api(`/api/lesson-items/${Number(activeId.slice(3))}/to-cross`, "POST", { topicId: currentTopicId });
        } else if (activeId.startsWith("wh-")) {
          const card = draggedCard.current ?? (e.active.data.current as { card?: WhCard } | undefined)?.card;
          if (!card) throw new Error("הכרטיס נעלם באמצע הגרירה. נסו שוב");
          if (card.kind === "peer") {
            await api("/api/items/copy", "POST", { sourceItemId: card.itemId, groupId, topicId: currentTopicId });
          } else {
            await api(
              `/api/groups/${groupId}/cross`,
              "POST",
              card.kind === "os" ? { urls: [card.url], topicId: currentTopicId } : { itemId: card.itemId, topicId: currentTopicId },
            );
          }
        }
        setCrossOpen(true);
        await load();
        bumpWarehouse();
      } catch (err) {
        setError(err instanceof Error ? err.message : "ההעברה נכשלה");
      } finally {
        setBusy(false);
      }
      return;
    }

    const dest = locate(overId);
    if (!dest) return;

    if (activeId.startsWith("wh-")) {
      const card = draggedCard.current ?? (e.active.data.current as { card?: WhCard } | undefined)?.card;
      if (!card) {
        setError("הכרטיס נעלם באמצע הגרירה. נסו שוב");
        return;
      }
      setActiveLesson(dest.lessonId);
      setBusy(true);
      try {
        if (card.kind === "os") {
          await api(`/api/lessons/${dest.lessonId}/links`, "POST", { urls: [card.url], index: dest.index });
        } else if (card.kind === "peer") {
          await api("/api/items/copy", "POST", { sourceItemId: card.itemId, lessonId: dest.lessonId, index: dest.index });
        } else {
          await api(`/api/lessons/${dest.lessonId}/items`, "POST", { itemId: card.itemId, index: dest.index });
        }
        await load();
        bumpWarehouse();
      } catch (err) {
        setError(err instanceof Error ? err.message : "ההוספה נכשלה");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!activeId.startsWith("li-")) return;
    const itemId = Number(activeId.slice(3));
    setData((prev) => {
      if (!prev) return prev;
      const moving = prev.lessons.flatMap((l) => l.items).find((x) => x.id === itemId);
      if (!moving) return prev;
      const lessons = prev.lessons.map((l) => ({ ...l, items: l.items.filter((x) => x.id !== itemId) }));
      const target = lessons.find((l) => l.id === dest.lessonId);
      if (target) target.items.splice(Math.min(dest.index, target.items.length), 0, { ...moving, lessonId: dest.lessonId });
      return { ...prev, lessons };
    });
    try {
      await api(`/api/lesson-items/${itemId}`, "PATCH", { move: { lessonId: dest.lessonId, index: dest.index } });
    } catch {
      setError("ההעברה נכשלה");
    }
    await load();
  }

  async function itemChange(id: number, patch: ItemPatch) {
    setData((prev) =>
      prev
        ? { ...prev, lessons: prev.lessons.map((l) => ({ ...l, items: l.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) })) }
        : prev,
    );
    try {
      await api(`/api/lesson-items/${id}`, "PATCH", patch);
    } catch {
      setError("השמירה נכשלה");
      await load();
    }
  }

  // סוג התוכן שייך לפריט עצמו, ולכן מתעדכן בכל מקום שבו הוא מופיע (שיעורים וקישורים כלליים).
  async function itemType(itemId: number, type: string) {
    setData((prev) =>
      prev
        ? {
            ...prev,
            lessons: prev.lessons.map((l) => ({
              ...l,
              items: l.items.map((x) => (x.item.id === itemId ? { ...x, item: { ...x.item, contentType: type } } : x)),
            })),
            crossItems: prev.crossItems.map((c) => (c.item.id === itemId ? { ...c, item: { ...c.item, contentType: type } } : c)),
          }
        : prev,
    );
    try {
      await api(`/api/items/${itemId}`, "PATCH", { contentType: type });
    } catch {
      setError("השמירה נכשלה");
      await load();
    }
  }

  // שם הפריט שייך לפריט עצמו, ולכן מתעדכן בכל מקום שבו הוא מופיע.
  async function itemRename(itemId: number, title: string) {
    setData((prev) =>
      prev
        ? {
            ...prev,
            lessons: prev.lessons.map((l) => ({
              ...l,
              items: l.items.map((x) => (x.item.id === itemId ? { ...x, item: { ...x.item, title } } : x)),
            })),
            crossItems: prev.crossItems.map((c) => (c.item.id === itemId ? { ...c, item: { ...c.item, title } } : c)),
          }
        : prev,
    );
    try {
      await api(`/api/items/${itemId}`, "PATCH", { title });
    } catch (e) {
      setError(e instanceof Error ? e.message : "שינוי השם נכשל");
      await load();
    }
  }

  async function itemDelete(id: number) {
    try {
      await api(`/api/lesson-items/${id}`, "DELETE");
    } finally {
      await load();
      bumpWarehouse();
    }
  }

  function scrollToEnd() {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTo({ left: -(el.scrollWidth - el.clientWidth), behavior: "smooth" });
    });
  }

  async function addLesson() {
    await api(`/api/groups/${groupId}/lessons`, "POST", { topicId: currentTopicId ?? undefined });
    await load();
    scrollToEnd();
  }

  // החלפת נושא: זוכרים אותו בשרת, כדי שבפעם הבאה הלוח ייפתח בו.
  function selectTopic(id: number) {
    if (!data || id === currentTopicId) return;
    setData({ ...data, sequence: { ...data.sequence, currentTopicId: id } });
    setActiveLesson(firstLessonOf(data, id));
    scrollRef.current?.scrollTo({ left: 0 });
    api(`/api/groups/${groupId}/current-topic`, "POST", { topicId: id }).catch(() => setError("שמירת הנושא נכשלה"));
  }

  async function addTopic() {
    try {
      await api(`/api/groups/${groupId}/topics`, "POST", {});
      setActiveLesson(null);
      await load();
      scrollRef.current?.scrollTo({ left: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "שגיאה");
    }
  }

  async function renameTopic(id: number, name: string) {
    await api(`/api/topics/${id}`, "PATCH", { name }).catch(() => setError("שינוי השם נכשל"));
    await load();
  }

  async function addCross(urls: string[]) {
    setBusy(true);
    try {
      for (const part of chunk(urls)) {
        await api(`/api/groups/${groupId}/cross`, "POST", { urls: part, topicId: currentTopicId });
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  async function removeCross(id: number) {
    await api(`/api/cross/${id}`, "DELETE");
    await load();
  }

  async function toggleCrossScope(c: CrossItem) {
    await api(`/api/cross/${c.id}`, "PATCH", { topicId: c.topicId === null ? currentTopicId : null }).catch(() => setError("השמירה נכשלה"));
    await load();
  }

  async function toggleCrossUnit(c: CrossItem) {
    await api(`/api/cross/${c.id}`, "PATCH", { duration: c.duration === "unit" ? null : "unit" }).catch(() => setError("השמירה נכשלה"));
    await load();
  }

  // פתיחה או הסתרה של שיעור אצל התלמידים.
  async function deleteLessonFlow(l: Lesson) {
    const what = l.items.length > 0 ? `השיעור "${l.title}" ו-${l.items.length} הפריטים שבו יוסרו מהרצף (הפריטים יישארו אצלך ב"שלי"), וגם הגשות תלמידים לשיעור יימחקו.` : `השיעור הריק "${l.title}" יימחק.`;
    if (!(await dialog.confirm({ title: "מחיקת שיעור", message: `${what}\nאי אפשר לבטל.`, confirmLabel: "מחיקה", danger: true }))) return;
    try {
      await api(`/api/lessons/${l.id}`, "DELETE");
    } catch (e) {
      setError(e instanceof Error ? e.message : "המחיקה נכשלה");
    }
    await load();
  }

  // הקצב: "אנחנו כאן", דילוג, וסימון הרחבה.
  async function paceLesson(l: Lesson, action: "here" | "skip" | "extension") {
    try {
      if (action === "here") await api(`/api/groups/${groupId}/pace`, "POST", { here: l.id });
      if (action === "skip") await api(`/api/lessons/${l.id}`, "PATCH", { skipped: !l.skipped });
      if (action === "extension") await api(`/api/lessons/${l.id}`, "PATCH", { kind: l.kind === "extension" ? "core" : "extension" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    }
    await load();
  }

  async function paceGroup(action: { pauseWeek?: boolean; skipExtensions?: boolean }) {
    try {
      await api(`/api/groups/${groupId}/pace`, "POST", action);
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    }
    await load();
  }

  // מעבר לשיעור של השבוע: פותח את הנושא שלו וגולל אליו.
  function goToHere() {
    goToLesson(data?.pace?.hereLessonId);
  }

  // קישור ישיר לשיעור (?lesson=<id>, למשל מהמייל של מוצאי השבת): פעם אחת, אחרי הטעינה הראשונה.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (!data || deepLinked.current) return;
    deepLinked.current = true;
    const id = Number(new URLSearchParams(window.location.search).get("lesson"));
    if (!id) return;
    window.history.replaceState(null, "", window.location.pathname);
    goToLesson(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  function goToLesson(id: number | null | undefined) {
    const lesson = data?.lessons.find((l) => l.id === id);
    if (!lesson) return;
    if (lesson.topicId != null && lesson.topicId !== currentTopicId) selectTopic(lesson.topicId);
    setActiveLesson(lesson.id);
    setTimeout(() => document.getElementById(`lesson-col-${lesson.id}`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }), 250);
  }

  async function toggleLessonOpen(l: Lesson) {
    try {
      await api(`/api/lessons/${l.id}/open`, "POST", { open: !l.openedAt });
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    }
    await load();
  }

  function hoverLesson(id: number) {
    if (enterTimer.current) clearTimeout(enterTimer.current);
    // בזמן גרירה השיעור הפעיל לא מתחלף: זה היה משנה את חיפוש המאגר ומטעין אותו מחדש מתחת לכרטיס שנגרר.
    if (dragKind) return;
    // השהיה קצרה: מעבר עכבר חולף בין שיעורים לא יגרום לקפיצות פריסה.
    enterTimer.current = setTimeout(() => setActiveLesson(id), 140);
  }

  if (!data) return <div className="p-10 text-muted">{error || "טוענים…"}</div>;

  const { group } = data;
  const topicColor = data.topics.find((t) => t.id === currentTopicId)?.color ?? "var(--blue)";
  const lessonCounts: Record<number, number> = {};
  for (const l of data.lessons) if (l.topicId != null) lessonCounts[l.topicId] = (lessonCounts[l.topicId] ?? 0) + 1;
  const visibleCross = data.crossItems.filter((c) => c.topicId === null || c.topicId === currentTopicId);

  const activeTitle = (
    activeLesson != null && titleDrafts[activeLesson] !== undefined
      ? titleDrafts[activeLesson]
      : (data.lessons.find((l) => l.id === activeLesson)?.title ?? "")
  ).trim();
  // שם ברירת מחדל ("שיעור 3") לא מחפש כלום; שם אמיתי הופך לחיפוש במחסן.
  const autoQuery = /^שיעור\s*\d*$/.test(activeTitle) ? "" : activeTitle;
  const presentLesson = presenting != null ? (data.lessons.find((l) => l.id === presenting) ?? null) : null;
  // שם ברירת מחדל של נושא ("נושא 2") לא עוזר לחיפוש.
  // תגיות לפוסט שנשלח מהרצף: תגיות הקבוצה, ובנוסף שם הנושא ושם השיעור (בלי שמות ברירת מחדל כמו "שיעור 3").
  const publishTags = (lesson: Lesson | undefined): string[] => {
    const topic = lesson ? data.topics.find((t) => t.id === lesson.topicId)?.name : undefined;
    const extra = [topic, lesson?.title].map((x) => x?.trim() ?? "").filter((x) => x && !/^(נושא|שיעור)s*d*$/.test(x));
    return [...new Set([...group.tags, ...extra])];
  };
  const rawTopic = data.topics.find((t) => t.id === currentTopicId)?.name?.trim() ?? "";
  const topicName = /^נושא\s*\d*$/.test(rawTopic) ? "" : rawTopic;
  const usedUrls = new Set([...data.lessons.flatMap((l) => l.items.map((x) => x.item.url)), ...data.crossItems.map((c) => c.item.url)]);

  return (
    <div className="px-5 py-8">
      <Tour id="board" steps={BOARD_TOUR} delay={1200} />
      <div className="mx-auto max-w-[110rem] mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">{group.name}</h1>
        {group.className && <span className="rounded-full bg-blue-soft text-blue-dark px-3 py-1 text-sm">כיתה {group.className}</span>}
        {group.subjectName && <span className="rounded-full bg-blue-soft text-blue-dark px-3 py-1 text-sm">{group.subjectName}</span>}
        {group.tags.map((t) => (
          <span key={t} className="rounded-full border border-line text-muted px-3 py-1 text-sm">
            {t}
          </span>
        ))}
        <button
          className={`btn-icon bg-white border border-line !p-2 ${settingsOpen ? "!bg-blue-soft !text-blue-dark" : ""}`}
          data-tip="הגדרות הקבוצה: כיתה, תחום ותגיות"
          data-tour="settings"
          aria-label="הגדרות הקבוצה"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((v) => !v)}
        >
          <Settings2 size={16} strokeWidth={2} />
        </button>
        <button className="btn-icon bg-white border border-line !p-2" data-tip="סיור מודרך בלוח" aria-label="סיור מודרך בלוח" onClick={() => startTour("board")}>
          <CircleHelp size={16} strokeWidth={2} />
        </button>
        <div className="ms-auto flex gap-2">
          <a className="btn btn-ghost" href={`/s/g/${group.id}`} data-tour="student-view" data-tip="כך התלמידים רואים את הקבוצה: רק שיעורים שפתחת להם">
            <GraduationCap size={16} strokeWidth={2} /> תצוגת תלמיד
          </a>
          {Object.values(subCounts.counts).reduce((n, c) => n + c.help, 0) > 0 && (
            <button className="btn btn-ghost !border-coral/50 !text-coral" onClick={() => setHelpOpen(true)} data-tip="תלמידים שביקשו עזרה במטלה: מה כתבו, ולסמן מה טופל">
              <LifeBuoy size={16} strokeWidth={2} /> בקשות עזרה
              <span className="rounded-full bg-coral px-2 py-0.5 text-xs font-bold tabular-nums text-white">{Object.values(subCounts.counts).reduce((n, c) => n + c.help, 0)}</span>
            </button>
          )}
          <a className="btn btn-ghost" href={`/g/${group.id}/overview`} data-tip="סיכום פעילות התלמידים: מטריצה, נושאים, ענן מושגים, כרטיס תלמיד ותובנות">
            <ChartColumn size={16} strokeWidth={2} /> סיכום ותובנות
          </a>
          <button className="btn btn-ghost" onClick={() => setManageOpen(true)} data-tip="לפתוח כמה שיעורים יחד, לסמן מטלות ולבחור מה מובלט לתלמידים">
            <ListChecks size={16} strokeWidth={2} /> ניהול תצוגה
          </button>
          <button
            className="btn btn-ghost"
            data-tour="join-code"
            data-tip="העתקת קישור לתלמידים. הקוד כבר בתוכו, אז אין צורך להזין אותו"
            data-tip-edge="left"
            onClick={() => {
              navigator.clipboard?.writeText(`${window.location.origin}/s?code=${group.joinCode}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={2} />}
            {copied ? "הקישור הועתק" : "קישור לתלמידים"}
            <span dir="ltr" className="font-mono text-xs tracking-widest text-muted">
              {group.joinCode}
            </span>
          </button>
        </div>
      </div>

      {/* הודעות צפות בתחתית המסך: בלוח ארוך (ובמובייל) הודעה בראש הדף לא נראית */}
      {(error || notice) && (
        <div className="pointer-events-none fixed inset-x-4 bottom-16 z-50 flex justify-center">
          <p
            className={`pointer-events-auto max-w-md rounded-full px-5 py-2.5 text-sm font-medium shadow-lg ${error ? "bg-coral text-white" : "bg-ink text-white"}`}
            role={error ? "alert" : "status"}
          >
            {error || notice}
          </p>
        </div>
      )}

      {manageOpen && (
        <StudentManage
          lessons={data.lessons.map((l) => ({
            id: l.id,
            title: l.title,
            topicId: l.topicId,
            openedAt: l.openedAt,
            items: l.items.map((li) => ({ id: li.id, phase: li.phase, isAssignment: li.isAssignment, featured: Boolean(li.featured), item: { title: li.item.title } })),
          }))}
          topics={data.topics}
          currentTopicId={data.sequence.currentTopicId}
          onChanged={load}
          onClose={() => setManageOpen(false)}
        />
      )}

      {settingsOpen && (
        <GroupSettings
          key={`${group.id}-${group.name}-${group.className}-${group.subjectName}-${group.tags.join("|")}`}
          group={group}
          terms={terms}
          topics={data.topics}
          lessonCounts={lessonCounts}
          shared={data.sequence.visibility === "followable"}
          autoReveal={Boolean(data.pace?.autoRevealSince)}
          digest={data.viewer?.digest !== false}
          onTopicsChanged={load}
          onClose={() => setSettingsOpen(false)}
          onSaved={() => {
            setSettingsOpen(false);
            load();
            bumpWarehouse();
          }}
        />
      )}

      {publishFor && (
        <PublishDialog
          item={publishFor.item}
          note={publishFor.note}
          context={{
            className: group.className,
            subjectName: group.subjectName,
            tags: publishTags(data.lessons.find((l) => l.id === publishFor.lessonId)),
          }}
          terms={terms}
          onClose={() => setPublishFor(null)}
          onDone={() => {
            setPublishFor(null);
            setNotice("הפריט נשלח לבדיקה, ויופיע בחומר פתוח אחרי אישור.");
            setTimeout(() => setNotice(""), 6000);
            load();
          }}
        />
      )}

      {previewFor &&
        (previewFor.item.kind === "openstuff" && previewFor.item.openstuffPostId ? (
          <PreviewDialog postId={previewFor.item.openstuffPostId} fallbackTitle={previewFor.item.title} onClose={() => setPreviewFor(null)} />
        ) : (
          <LinkPreviewDialog
            title={previewFor.item.title}
            url={previewFor.item.url}
            imageUrl={previewFor.item.imageUrl}
            siteName={previewFor.item.siteName}
            isImage={previewFor.item.kind === "image"}
            onClose={() => setPreviewFor(null)}
          />
        ))}

      {helpOpen && <HelpDialog groupId={group.id} onClose={() => setHelpOpen(false)} onChanged={load} />}

      {subsFor && (
        <SubmissionsDialog
          lessonItemId={subsFor.id}
          title={subsFor.item.title}
          onClose={() => {
            setSubsFor(null);
            load();
          }}
        />
      )}

      {activityFor && (
        <ActivityDialog
          lessonItemId={activityFor.id}
          title={activityFor.item.title}
          url={activityFor.item.url}
          onClose={() => {
            setActivityFor(null);
            load();
          }}
        />
      )}

      {htmlFor && (
        <HtmlDialog
          target={htmlFor}
          onClose={() => setHtmlFor(null)}
          onSaved={() => {
            setHtmlFor(null);
            load();
          }}
        />
      )}

      {publishLessonFor && (
        <PublishLessonDialog
          lesson={publishLessonFor}
          context={{ className: group.className, subjectName: group.subjectName, tags: publishTags(publishLessonFor) }}
          terms={terms}
          onClose={() => {
            setPublishLessonFor(null);
            load();
          }}
          onDone={() => {
            setPublishLessonFor(null);
            load();
          }}
        />
      )}

      {presentLesson && (
        <LessonMode
          key={presentLesson.id}
          lesson={presentLesson}
          number={visibleLessons.findIndex((l) => l.id === presentLesson.id) + 1}
          color={topicColor}
          groupId={groupId}
          groupName={group.name}
          topicName={topicName}
          nextLesson={visibleLessons[visibleLessons.findIndex((l) => l.id === presentLesson.id) + 1] ?? null}
          onClose={() => {
            setPresenting(null);
            load();
          }}
        />
      )}

      <FlowGuide
        steps={[
          { key: "lessons", label: "שיעורים", done: data.lessons.length > 0 },
          { key: "items", label: "פריטים", done: data.lessons.some((l) => l.items.length > 0) },
          { key: "students", label: "תלמידים", done: data.lessons.some((l) => l.openedAt) },
        ]}
        hint={
          data.lessons.length === 0
            ? "בונים את הרצף: מוסיפים שיעור ראשון לנושא."
            : !data.lessons.some((l) => l.items.length > 0)
              ? "תולים פריטים בשיעור: גוררים מהמאגר שלמטה, או מדביקים קישור או תמונה בתוך השיעור."
              : `פותחים שיעור לתלמידים (בתפריט ‘…’ של השיעור). התלמידים מצטרפים מהקישור שמעתיקים בכפתור "קישור לתלמידים" (הקוד ${group.joinCode}).`
        }
        action={
          data.lessons.length === 0
            ? { label: "הוספת שיעור", onClick: addLesson }
            : !data.lessons.some((l) => l.items.length > 0)
              ? { label: "למאגר", onClick: () => document.getElementById("warehouse")?.scrollIntoView({ behavior: "smooth", block: "start" }) }
              : (() => {
                  const first = data.lessons.find((l) => l.items.length > 0);
                  return first ? { label: "פתיחה לתלמידים", onClick: () => toggleLessonOpen(first) } : undefined;
                })()
        }
      />

      {placing && <PlaceMode item={placing} busy={busy} onPlace={placePending} onCancel={() => setPlacing(null)} />}
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={resetDrag}
      >
        <div className="mx-auto flex max-w-[110rem] flex-col gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <YearTimeline
              groupId={groupId}
              topics={data.topics.map((t) => ({ id: t.id, name: t.name, color: t.color, startDate: t.startDate ?? null, endDate: t.endDate ?? null }))}
              onTopicDates={(id, dates) => {
                // התקופה מתעדכנת מיד על המסך ונשמרת ברקע.
                setData((d) => (d ? { ...d, topics: d.topics.map((t) => (t.id === id ? { ...t, ...dates } : t)) } : d));
                api(`/api/topics/${id}`, "PATCH", dates).catch(() => setError("שמירת התקופה נכשלה"));
              }}
            />
            {data.pace && (
              <PaceStrip
                pace={data.pace}
                lessons={data.lessons}
                topics={data.topics}
                onGoHere={goToHere}
                onPause={() => paceGroup({ pauseWeek: true })}
                onSkipExtensions={() => paceGroup({ skipExtensions: true })}
              />
            )}
            <TopicBar
              topics={data.topics}
              lessonCounts={lessonCounts}
              currentId={currentTopicId}
              onSelect={selectTopic}
              onRename={renameTopic}
              onAdd={addTopic}
            />

            {/* האזור של הנושא: אותו גוון כמו הלשונית הפעילה, כך שברור אילו שיעורים שייכים לאיזה נושא */}
            <section
              className={`relative rounded-3xl border p-4 pt-3 ${expandedLesson != null ? "!pb-0 !border-b-0 !rounded-b-none" : ""}`}
              style={{
                background: topicTint(topicColor, 12),
                borderColor: topicTint(topicColor, 38),
                marginTop: -1,
                borderStartStartRadius: data.topics[0]?.id === currentTopicId ? 0 : undefined,
              }}
              aria-label={`שיעורים בנושא ${topicName || "הנוכחי"}`}
            >
              <div className="mb-1 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <LessonTimeline
                    lessons={visibleLessons.map((l) => ({ id: l.id, title: l.title, hasItems: l.items.length > 0, open: Boolean(l.openedAt) }))}
                    activeId={activeLesson}
                    color={topicColor}
                    onPick={(id) => {
                      setActiveLesson(id);
                      // בתצוגה מרווחת הלחיצה מחליפה את השיעור המוצג.
                      setExpandedLesson((cur) => (cur != null ? id : cur));
                      document.getElementById(`lesson-col-${id}`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                    }}
                  />
                </div>
                <button className="btn btn-primary shrink-0" onClick={addLesson} data-tour="new-lesson" data-tip="שיעור חדש בסוף הנושא">
                  <Plus size={16} strokeWidth={2} /> שיעור חדש
                </button>
              </div>

              {expandedLesson != null && visibleLessons.some((l) => l.id === expandedLesson) ? (
                (() => {
                  const l = visibleLessons.find((x) => x.id === expandedLesson)!;
                  return (
                    <LessonView
                      lesson={l}
                      color={topicColor}
                      dropTarget={overLesson === l.id && dragKind === "item"}
                      types={CONTENT_TYPES.filter((t) => t.name !== "תבנית").map((t) => ({ name: t.name as string, icon: t.icon, color: TYPE_COLOR[t.name] }))}
                      onType={(itemId, type) => itemType(itemId, type)}
                      onRename={(title) => api(`/api/lessons/${l.id}`, "PATCH", { title }).then(load)}
                      footer={<PasteZone onUrls={(urls) => addUrls(l.id, urls)} busy={busy} compact onImages={(files) => addImages(l.id, files)} onHtml={(html) => setHtmlFor({ lessonId: l.id, html })} />}
                      onClose={() => setExpandedLesson(null)}
                      onPresent={() => setPresenting(l.id)}
                      onItemChange={itemChange}
                      onItemDelete={itemDelete}
                      onPreview={(id) => {
                        const li = l.items.find((x) => x.id === id);
                        if (li) setPreviewFor(li);
                      }}
                    />
                  );
                })()
              ) : (
              <div className="relative">
                <ScrollArrows scrollRef={scrollRef} watchKey={`${currentTopicId}-${visibleLessons.length}`} color={topicColor} />
                <div ref={scrollRef} className="overflow-x-auto no-scrollbar py-2">
                  <SortableContext items={visibleLessons.map((l) => `ls-${l.id}`)} strategy={horizontalListSortingStrategy}>
                    <div className="flex gap-4 items-start w-max min-w-full">
                      {visibleLessons.map((l, i) => (
                        <LessonColumn
                          key={l.id}
                          lesson={l}
                          index={i}
                          color={topicColor}
                          active={activeLesson === l.id}
                          dropTarget={overLesson === l.id && dragKind === "item"}
                          dragging={dragKind === "item"}
                          busy={busy}
                          onEnter={() => hoverLesson(l.id)}
                          onLeave={() => enterTimer.current && clearTimeout(enterTimer.current)}
                          onAddUrls={(urls) => addUrls(l.id, urls)}
                          onRename={(title) => api(`/api/lessons/${l.id}`, "PATCH", { title }).then(load)}
                          onTitleDraft={(t) => setTitleDrafts((p) => ({ ...p, [l.id]: t }))}
                          onItemChange={itemChange}
                          onItemDelete={itemDelete}
                          onPublish={setPublishFor}
                          onItemType={itemType}
                          onItemRename={itemRename}
                          onPublishLesson={() => setPublishLessonFor(l)}
                          onPresent={() => setPresenting(l.id)}
                          onExpand={() => {
                            setActiveLesson(l.id);
                            setExpandedLesson(l.id);
                          }}
                          onToggleOpen={() => toggleLessonOpen(l)}
                          onDelete={() => deleteLessonFlow(l)}
                          subCounts={subCounts}
                          onSubs={setSubsFor}
                          onPreview={setPreviewFor}
                          onAddImages={(files) => addImages(l.id, files)}
                          actCounts={actCounts}
                          onActivity={setActivityFor}
                          onHtml={setHtmlFor}
                          thisWeek={data.pace?.thisWeek ?? null}
                          isHere={data.pace?.hereLessonId === l.id}
                          onPace={(action) => paceLesson(l, action)}
                        />
                      ))}
                      <button
                        className="flex h-28 w-52 shrink-0 flex-col items-center justify-center gap-1.5 rounded-3xl border-2 border-dashed text-sm font-medium transition hover:bg-white/60"
                        style={{ borderColor: topicTint(topicColor, 55), color: topicColor }}
                        onClick={addLesson}
                      >
                        <Plus size={22} strokeWidth={2} />
                        {visibleLessons.length === 0 ? "מוסיפים את השיעור הראשון" : "שיעור חדש"}
                      </button>
                    </div>
                  </SortableContext>
                </div>
              </div>
              )}
            </section>
          </div>

          <CrossSection
            open={crossOpen}
            onToggle={() => setCrossOpen((v) => !v)}
            items={visibleCross}
            topicColor={topicColor}
            dragging={dragKind === "item" && !dragFromCross}
            isOver={overCross && !dragFromCross}
            busy={busy}
            currentTopicId={currentTopicId}
            onAddUrls={addCross}
            onRemove={removeCross}
            onToggleScope={toggleCrossScope}
            onToggleUnit={toggleCrossUnit}
          />
        </div>

        <Warehouse
          groupId={groupId}
          usedUrls={usedUrls}
          refreshKey={warehouseKey}
          autoQuery={autoQuery}
          autoKey={activeLesson}
          topicName={topicName}
          onItemsChanged={bumpWarehouse}
          onAddToLesson={addCardToActiveLesson}
        />

        <DragOverlay dropAnimation={null}>
          {dragCard && (
            <div className="flex items-center gap-2.5 bg-white border-2 border-blue rounded-xl p-2 shadow-2xl w-72 cursor-grabbing">
              {dragCard.kind !== "lesson" && <Thumb item={dragCard} size={40} />}
              <p className="text-sm font-medium line-clamp-2">{dragCard.kind === "lesson" ? `שיעור: ${dragCard.title}` : dragCard.title}</p>
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const teachers = pgTable(
  "teachers",
  {
    id: serial("id").primaryKey(),
    displayName: text("display_name").notNull(),
    // חיבור לחשבון חומר פתוח (וורדפרס) ולחשבון Google הארגוני. שניהם אופציונליים עד שמחברים.
    wpUserId: integer("wp_user_id"),
    googleEmail: text("google_email"),
    // מנהלת המערכת: נקבע בכל כניסה לפי הרשאת manage_options בחומר פתוח ורשימת ADMIN_EMAILS.
    isAdmin: boolean("is_admin").notNull().default(false),
    // הושעתה מהמערכת (המנהלת יכולה להשעות מורה בלי למחוק את הנתונים שלו).
    blocked: boolean("blocked").notNull().default(false),
    // עורכת פריסות: יכולה לסמן רצף שלה כפריסה בספרייה. נקבע בכל כניסה לפי יכולת בחומר פתוח.
    isEditor: boolean("is_editor").notNull().default(false),
    // ביטלה את מייל מוצאי השבת.
    digestOptOut: boolean("digest_opt_out").notNull().default(false),
    lastLoginAt: timestamp("last_login_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("teachers_wp_user_id_idx").on(t.wpUserId)],
);

export const groups = pgTable("groups", {
  id: serial("id").primaryKey(),
  teacherId: integer("teacher_id")
    .notNull()
    .references(() => teachers.id),
  name: text("name").notNull(),
  // הקשר שמתייג אוטומטית כל פריט שנתלה ברצף של הקבוצה.
  className: text("class_name"),
  subjectName: text("subject_name"),
  // תגיות נוספות של הקבוצה (חנ"מ, חמ"ד, ממלכתי...). נשלחות עם כל פריט שמפרסמים מהרצף לחומר פתוח.
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  schoolYear: text("school_year").notNull(),
  joinCode: text("join_code").notNull().unique(),
  archivedAt: timestamp("archived_at"),
  // פח: הקבוצה מוסתרת מהמורה ומהתלמידים ואפשר לשחזר אותה.
  deletedAt: timestamp("deleted_at"),
  // סדר ידני במסך הקבוצות. ריק = עדיין לא סודרה ידנית.
  sortOrder: integer("sort_order"),
  // צבע שהמורה בחרה לתיקייה (hex). ריק = ברירת המחדל.
  color: text("color"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sequences = pgTable("sequences", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id")
    .notNull()
    .references(() => groups.id),
  title: text("title").notNull(),
  // נתוני שיתוף בין מורים: private | followable | template
  visibility: text("visibility").notNull().default("private"),
  // מיקום "אנחנו כאן": שיעור שעד אליו הרצף נחשף לתלמידים.
  currentLessonId: integer("current_lesson_id"),
  // הנושא שפתוח במסך המורה; נשמר כדי לחזור אליו בפעם הבאה.
  currentTopicId: integer("current_topic_id"),
  // הקצב: שיעור אחד לשבוע. העוגן = "השיעור הזה נלמד בשבוע הזה" (תאריך יום ראשון), והשאר מתפרסים ממנו.
  paceAnchorLessonId: integer("pace_anchor_lesson_id"),
  paceAnchorWeek: text("pace_anchor_week"),
  // חשיפה אוטומטית לתלמידים: מאיזה שבוע (יום ראשון) שיעורים נחשפים לפי השבוע שלהם. ריק = כבוי.
  autoRevealSince: text("auto_reveal_since"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// נושא =קבוצת שיעורים רצופה ברצף (יחידה), עם צבע משלו בסרגל הנושאים.
export const topics = pgTable("topics", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id")
    .notNull()
    .references(() => sequences.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  // תקופה משוערת על הציר השנתי (YYYY-MM-DD). שניהם ריקים = הנושא לא מסומן על הציר.
  startDate: text("start_date"),
  endDate: text("end_date"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// אירוע שהמורה נעצה על הציר השנתי של הקבוצה: מבחן, שיעור שמתבטל, או כל דבר אחר.
export const timelineEvents = pgTable("timeline_events", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  kind: text("kind").notNull().default("other"),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const lessons = pgTable("lessons", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id")
    .notNull()
    .references(() => sequences.id),
  topicId: integer("topic_id").references(() => topics.id),
  position: integer("position").notNull(),
  title: text("title").notNull(),
  // כשהשיעור פורסם כאוסף בחומר פתוח: מזהה האוסף וכתובתו. פרסום חוזר מעדכן את אותו אוסף.
  publishedCollectionId: integer("published_collection_id"),
  publishedCollectionUrl: text("published_collection_url"),
  publishedAt: timestamp("published_at"),
  // "מה נלמד היום" (שקופית הפתיחה) ו"אז מה למדנו" (הסיכום). טקסט חופשי, שורה לכל נקודה.
  goals: text("goals").notNull().default(""),
  recap: text("recap").notNull().default(""),
  // מתי השיעור נפתח לתלמידים. ריק = עדיין מוסתר מהם.
  openedAt: timestamp("opened_at"),
  // core | extension. שיעור הרחבה/רשות מהפריסה: תופס שבוע, ואפשר לדלג עליו.
  kind: text("kind").notNull().default("core"),
  // דילוג: השיעור נשאר ברצף אבל לא תופס שבוע בקצב.
  skipped: boolean("skipped").notNull().default(false),
  // שעות הבלוק בתוכנית הלימודים (מהפריסה), למידע: "5".
  hours: text("hours"),
  // המורה הסתירה ידנית: החשיפה האוטומטית לא תפתח את השיעור.
  revealHold: boolean("reveal_hold").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// פריט =קישור או קובץ, ללא תלות בשיעור. אותו פריט יכול להופיע בכמה שיעורים.
export const items = pgTable("items", {
  id: serial("id").primaryKey(),
  teacherId: integer("teacher_id")
    .notNull()
    .references(() => teachers.id),
  url: text("url").notNull(),
  title: text("title").notNull(),
  imageUrl: text("image_url"),
  siteName: text("site_name"),
  // openstuff | youtube | video | slides | doc | file | game | link | html | image | note
  // note = טקסט בלבד (רקע למורה מהפריסה): הטקסט ב-meta.text, ו-url הוא מזהה פנימי rezef:note:...
  kind: text("kind").notNull().default("link"),
  // סוג התוכן, באותן קטגוריות של חומר פתוח: סרטון, מצגת, להדפסה, מערך שיעור, פעילות, כלי דיגיטלי, תבנית, אחר.
  // מפוסט של חומר פתוח נגזר מהקטגוריה שלו; לקישור חיצוני מנוחש לפי הסוג, והמורה יכולה לשנות.
  contentType: text("content_type"),
  openstuffPostId: integer("openstuff_post_id"),
  // תיוג שנשלף אוטומטית: { classes: string[], subjects: string[], author: string }
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  // כשפורסם מהרצף לחומר פתוח: מזהה הפוסט (ממתין לאישור) ומתי נשלח.
  publishedPostId: integer("published_post_id"),
  publishedAt: timestamp("published_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const lessonItems = pgTable("lesson_items", {
  id: serial("id").primaryKey(),
  lessonId: integer("lesson_id")
    .notNull()
    .references(() => lessons.id, { onDelete: "cascade" }),
  itemId: integer("item_id")
    .notNull()
    .references(() => items.id),
  position: integer("position").notNull(),
  // הקניה | תרגול | הערכה | רקע | העשרה
  phase: text("phase"),
  note: text("note").notNull().default(""),
  // רמת קושי לחומרים מדורגים: base | mid | advanced
  level: text("level"),
  isAssignment: boolean("is_assignment").notNull().default(false),
  // הנחיות המורה לתלמידים למטלה (טקסט עם הדגשה, כותרת ורשימה). מוצג בפאנל הצד של התלמיד.
  instructions: text("instructions").notNull().default(""),
  // הפריט המובלט בעמוד התלמיד (כרטיס גדול, ראשון). פריט אחד לכל היותר בשיעור.
  featured: boolean("featured").notNull().default(false),
  // משך מתוכנן, באותה סקאלה כמו טופס ההעלאה בחומר פתוח: quarter | half | lesson | double | unit
  duration: text("duration"),
  // המורה הסכימה שהערת השימוש תופיע בחומר פתוח ("איך משתמשים"). ברירת מחדל: פרטית.
  shareNote: boolean("share_note").notNull().default(false),
  // מפגש חדש מתחיל בפריט הזה: שבוע אחד (שיעור ברצף) אפשר לפצל לכמה מפגשים, עם קו מפריד ביניהם.
  sessionBreak: boolean("session_break").notNull().default(false),
  // הוחלף ב-duration. נשאר בסכמה כדי לא למחוק עמודה בייצור; אפשר להסיר במיגרציה עתידית.
  minutes: integer("minutes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// פריטים רוחביים: תכנון יחידה, תרגיל חוזר, בוחן קבוע. שייכים לרצף, לא לשיעור.
export const crossItems = pgTable("cross_items", {
  id: serial("id").primaryKey(),
  sequenceId: integer("sequence_id")
    .notNull()
    .references(() => sequences.id, { onDelete: "cascade" }),
  itemId: integer("item_id")
    .notNull()
    .references(() => items.id),
  note: text("note").notNull().default(""),
  // שיוך לנושא. ריק = חל על כל הנושאים.
  topicId: integer("topic_id").references(() => topics.id, { onDelete: "set null" }),
  // "unit" = יחידה ארוכה (נפרסת על כמה מפגשים). מתאים לקישורים כלליים בלבד, לא לפריט בשיעור.
  duration: text("duration"),
  // none | weekly | monthly: תזכורת חזרה בלבד, בלי לוגיקת תזמון בשלב 1.
  repeat: text("repeat").notNull().default("none"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const follows = pgTable("follows", {
  id: serial("id").primaryKey(),
  followerTeacherId: integer("follower_teacher_id")
    .notNull()
    .references(() => teachers.id),
  sequenceId: integer("sequence_id")
    .notNull()
    .references(() => sequences.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const allowedDomains = pgTable("allowed_domains", {
  domain: text("domain").primaryKey(),
  region: text("region"),
  note: text("note"),
});

// תלמיד: מזוהה רק לפי חשבון Google הארגוני. לא נשמרים שם או כתובת מייל, רק מזהה החשבון והדומיין.
export const students = pgTable("students", {
  id: serial("id").primaryKey(),
  googleSub: text("google_sub").notNull().unique(),
  domain: text("domain").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// שיוך תלמיד לקבוצת לימוד, עם כינוי שהתלמיד בחר (והמורה יכולה לערוך). כינוי נפרד לכל קבוצה.
export const memberships = pgTable(
  "memberships",
  {
    id: serial("id").primaryKey(),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    groupId: integer("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    nickname: text("nickname").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("memberships_student_group_idx").on(t.studentId, t.groupId)],
);

// סימון "הגשתי" של תלמיד על פריט שהוגדר כמטלת הגשה.
export const submissions = pgTable(
  "submissions",
  {
    id: serial("id").primaryKey(),
    membershipId: integer("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    lessonItemId: integer("lesson_item_id")
      .notNull()
      .references(() => lessonItems.id, { onDelete: "cascade" }),
    doneAt: timestamp("done_at").defaultNow().notNull(),
    // מה שהתלמיד מגיש: תשובה בטקסט, קישור לעבודה, כמה היה קשה (1 קל, 2 בסדר, 3 קשה) ובקשת עזרה.
    answer: text("answer").notNull().default(""),
    link: text("link"),
    rating: integer("rating"),
    needsHelp: boolean("needs_help").notNull().default(false),
    // איזו עזרה התלמיד צריך (טקסט חופשי), ומתי המורה סימנה שהעניין טופל. בקשה חדשה או שינוי בטקסט פותחים אותה מחדש.
    helpNote: text("help_note").notNull().default(""),
    helpResolvedAt: timestamp("help_resolved_at"),
    // משוב קצר מהמורה, שהתלמיד רואה ליד ההגשה.
    feedback: text("feedback").notNull().default(""),
    feedbackAt: timestamp("feedback_at"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("submissions_member_item_idx").on(t.membershipId, t.lessonItemId)],
);

// פתק פרטי של תלמיד ליד פריט: הערה לעצמו ודירוג (1 עד 5 כוכבים). נראה רק לתלמיד, ולא מדווח למורה.
export const itemNotes = pgTable(
  "item_notes",
  {
    id: serial("id").primaryKey(),
    membershipId: integer("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    lessonItemId: integer("lesson_item_id")
      .notNull()
      .references(() => lessonItems.id, { onDelete: "cascade" }),
    note: text("note").notNull().default(""),
    stars: integer("stars"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("item_notes_member_item_idx").on(t.membershipId, t.lessonItemId)],
);

// סימון "כבר צפיתי" של תלמיד על פריט. פרטי לתלמיד, לבחירתו, ולא מדווח למורה.
export const itemSeen = pgTable(
  "item_seen",
  {
    id: serial("id").primaryKey(),
    membershipId: integer("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    lessonItemId: integer("lesson_item_id")
      .notNull()
      .references(() => lessonItems.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("item_seen_member_item_idx").on(t.membershipId, t.lessonItemId)],
);

// "תצוגת לוח": תמונה של מה שהמורה ציירה על המסך במצב שיעור, שנשמרת לתלמידים.
export const lessonBoards = pgTable("lesson_boards", {
  id: serial("id").primaryKey(),
  lessonId: integer("lesson_id")
    .notNull()
    .references(() => lessons.id, { onDelete: "cascade" }),
  // תמונה מוקטנת כ-data URL (webp), כדי לא לנהל אחסון קבצים נפרד בשלב הזה.
  image: text("image").notNull(),
  caption: text("caption").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// קבצים שהמורה העלתה (בשלב הזה תמונות בלבד). נשמרים במסד עצמו, כדי שיגובו איתו ולא יידרש אחסון נפרד.
export const files = pgTable("files", {
  id: serial("id").primaryKey(),
  // מזהה אקראי בכתובת הקובץ: הקובץ ציבורי למי שיש לו את הכתובת (תלמידים צריכים לראות אותו), אבל אי אפשר לנחש אותה.
  token: text("token").notNull().unique(),
  teacherId: integer("teacher_id")
    .notNull()
    .references(() => teachers.id),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  // התוכן ב-base64.
  data: text("data").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// הגדרות מערכת שהמנהלת קובעת מהאזור שלה (מפתח וערך טקסט).
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// מעקב של מורה אחרי מורה. ההיקף קובע מתי התוכן של המורה שעוקבים אחריה מוצע במאגר:
// רשימות ריקות = תמיד; אחרת רק כשבונים רצף בתחום או בכיתה שנבחרו.
export const teacherFollows = pgTable(
  "teacher_follows",
  {
    id: serial("id").primaryKey(),
    followerId: integer("follower_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    followedId: integer("followed_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    subjects: jsonb("subjects").$type<string[]>().notNull().default([]),
    classes: jsonb("classes").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("teacher_follows_pair_idx").on(t.followerId, t.followedId)],
);

// פעילות HTML שהמורה הדביקה (משחק, לומדה או סימולציה מקנבס של בינה). הקוד נשמר כאן ומוגש מכתובת אקראית
// בתוך ארגז חול (בלי גישה לעוגיות ולנתוני האתר). לכל פעילות יש פריט (items) מסוג html שמצביע אליה.
export const htmlActivities = pgTable("html_activities", {
  id: serial("id").primaryKey(),
  token: text("token").notNull().unique(),
  teacherId: integer("teacher_id")
    .notNull()
    .references(() => teachers.id),
  itemId: integer("item_id")
    .notNull()
    .references(() => items.id, { onDelete: "cascade" }),
  html: text("html").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type ActivityAnswer = {
  // מזהה השאלה בתוך הפעילות, נוסח השאלה, והמושג או המיומנות שהיא בודקת.
  id?: string;
  q?: string;
  concept?: string;
  // true/false לשאלה שנבדקת אוטומטית; null לתשובה פתוחה שהמורה קוראת בעצמה.
  correct: boolean | null;
  response?: string;
  expected?: string;
  // "poll": שאלת סקר או השערה בלי תשובה נכונה, שהמורה רואה כהתפלגות. hint: התלמיד השתמש ברמז.
  kind?: "poll";
  hint?: boolean;
  at: number;
};

// ניסיון אחד של תלמיד בפעילות HTML: כל פתיחה של הפעילות היא ניסיון. הדיווח מגיע מהדף של התלמיד בזמן העבודה.
export const activityAttempts = pgTable(
  "activity_attempts",
  {
    id: serial("id").primaryKey(),
    membershipId: integer("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    lessonItemId: integer("lesson_item_id")
      .notNull()
      .references(() => lessonItems.id, { onDelete: "cascade" }),
    // מזהה אקראי שהדפדפן בוחר לניסיון, כדי שדיווחים חוזרים יעדכנו את אותה שורה.
    clientKey: text("client_key").notNull(),
    // זמן עבודה פעיל בשניות (הלשונית גלויה והתלמיד פעיל), לא הזמן שהחלון היה פתוח.
    activeSeconds: integer("active_seconds").notNull().default(0),
    answers: jsonb("answers").$type<ActivityAnswer[]>().notNull().default([]),
    progress: integer("progress"),
    finished: boolean("finished").notNull().default(false),
    score: integer("score"),
    maxScore: integer("max_score"),
    summary: text("summary").notNull().default(""),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("activity_attempts_key_idx").on(t.membershipId, t.lessonItemId, t.clientKey)],
);

// "מתאים": מורה גררה פריט מההצעות אל שיעור. הפריט עולה בהצעות לחיפוש דומה (שלה, ואם כמה מורים הסכימו, גם של אחרות).
export const relevancePicks = pgTable(
  "relevance_picks",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    postId: integer("post_id").notNull(),
    context: text("context").notNull(),
    stems: text("stems").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("relevance_picks_unique_idx").on(t.teacherId, t.postId, t.stems)],
);

// "לא קשור": מורה סימנה שפריט מהמאגר לא שייך לחיפוש מסוים (למשל "קשר כימי" מחזיר גרף במתמטיקה).
// stems הם שורשי המילים של ההקשר, כדי שגם "קשרים כימיים" יתאימו.
export const relevanceFlags = pgTable(
  "relevance_flags",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    postId: integer("post_id").notNull(),
    context: text("context").notNull(),
    stems: text("stems").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("relevance_flags_unique_idx").on(t.teacherId, t.postId, t.stems)],
);
// מפתחות גישה לסוכנים (בוטים): כל מפתח פועל בשם מורה אחת, בלי כניסה עם סיסמה. נשמר רק גיבוב, והמפתח המלא מוצג פעם אחת.
export const agentKeys = pgTable(
  "agent_keys",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    label: text("label").notNull().default(""),
    keyHash: text("key_hash").notNull(),
    // תחילת המפתח, כדי שאפשר יהיה לזהות אותו ברשימה.
    prefix: text("prefix").notNull(),
    lastUsedAt: timestamp("last_used_at"),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("agent_keys_hash_idx").on(t.keyHash)],
);
// פריסה שנתית: סוג נפרד מהרצף. scope=catalog: פריסה בקטלוג (בבעלות עורכת). scope=personal: העתק של מורה לקבוצה,
// שהיא עורכת ואז מפעילה (activatedAt) והוא מתלבש ברצף כנושאים, שיעורים ורקע.
export const plans = pgTable("plans", {
  id: serial("id").primaryKey(),
  scope: text("scope").notNull().default("catalog"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  // קריטריוני הסינון של הקטלוג. תחום דעת ושכבה תמיד; מגזר וספר מלווה כשרלוונטי.
  subject: text("subject"),
  grade: text("grade"),
  sector: text("sector"),
  textbook: text("textbook"),
  // catalog: draft | published
  status: text("status").notNull().default("published"),
  ownerTeacherId: integer("owner_teacher_id")
    .notNull()
    .references(() => teachers.id),
  // personal בלבד: הקבוצה שהפריסה שלה, והפריסה בקטלוג שממנה הועתקה.
  groupId: integer("group_id").references(() => groups.id, { onDelete: "cascade" }),
  sourcePlanId: integer("source_plan_id"),
  activatedAt: timestamp("activated_at"),
  sourceUrl: text("source_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const planTopics = pgTable("plan_topics", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id")
    .notNull()
    .references(() => plans.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  name: text("name").notNull(),
  // כותרת משנה: הפירוט שאינו נכנס בשם הקצר של הנושא.
  subtitle: text("subtitle").notNull().default(""),
});

export const planLessons = pgTable("plan_lessons", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id")
    .notNull()
    .references(() => plans.id, { onDelete: "cascade" }),
  topicId: integer("topic_id")
    .notNull()
    .references(() => planTopics.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  title: text("title").notNull(),
  // "מה נלמד": נקודות, שורה לכל נקודה.
  goals: text("goals").notNull().default(""),
  // החומר היבש: רקע למורה, מה אמור להילמד בשיעור.
  background: text("background").notNull().default(""),
  // core | extension
  kind: text("kind").notNull().default("core"),
  hours: text("hours"),
});

import { CONTENT_TYPES } from "./unfurl";
import { DURATIONS, LEVELS, MAX_OPS, PHASES } from "./agent-ops";

// החוזה שסוכן מגלה לבד מ-GET /api/agent?action=help. ללא מפתח.
export function helpDoc(origin: string) {
  const api = `${origin}/api/agent`;
  const itemFields = {
    type: `סוג תוכן: ${CONTENT_TYPES.join(" | ")}`,
    phase: `שלב בשיעור: ${PHASES.join(" | ")} (או null לניקוי)`,
    duration: `זמן משוער: five=5 דק' | quarter=רבע שעה | half=חצי שעה | lesson=שיעור | double=שיעור כפול (או null)`,
    level: `רמה: ${LEVELS.join(" | ")} (או null)`,
    note: "הערה למורה, עד 2000 תווים",
    assignment: "true = משימת הגשה לתלמידים",
    session_break: "true = מפגש חדש מתחיל בפריט הזה: קו מפריד שמפצל את השיעור (שבוע) לכמה מפגשים. לא חל על הפריט הראשון בשיעור",
    featured: "true = הפריט המובלט בעמוד התלמיד (אחד לכל שיעור; הדלקה מכבה את הקודם)",
  };
  return {
    name: "הרצף של חומר פתוח — API לסוכנים",
    about: "סוכן עובד בשם מורה אחת, עם אותן הרשאות שלה, במקביל אליה. כל מה שהסוכן עושה מופיע מיד באתר.",
    auth: {
      how: "מפתח סוכן בכותרת `X-Key: rzf_...` (או `Authorization: Bearer rzf_...`, או `?key=rzf_...`). בלי עוגיות.",
      get_key: `${origin}/agent (המורה נכנסת, יוצרת מפתח, ומעתיקה; מוצג פעם אחת ואפשר לבטל בכל רגע)`,
      public: ["?action=help"],
    },
    endpoints: {
      help: `GET ${api}?action=help — המסמך הזה (ללא מפתח)`,
      groups: `GET ${api}?action=groups — רשימת הקבוצות של המורה (id, name)`,
      state: `GET ${api}?action=state&group=<id או חלק מהשם> — תמונת מצב קומפקטית: נושאים, שיעורים, פריטים עם מזהים. group אפשר להשמיט כשיש קבוצה אחת`,
      library: `GET ${api}?action=plans — פריסות מוכנות בספרייה (id, name, lessons), להחלה עם apply_plan`,
      ops: `POST ${api}?action=ops — גוף JSON: {"group":..., "stop_on_error":false, "ops":[...]} עד ${MAX_OPS} פעולות. כל פעולה מדווחת לחוד ב-results; כשל אחד לא עוצר את האחרות`,
    },
    addressing: {
      by_id: "מזהה מספרי מ-state, למשל \"lesson\": 41",
      by_name: "טקסט או {\"match\":\"חלק מהשם\"}: התאמה מדויקת קודמת, אחריה הכלה. בכמה התאמות חוזר {ok:false, code:\"ambiguous\", candidates:[{id,title,where}]} — חזרו עם מזהה",
      item_note: "\"item\" הוא פריט בתוך שיעור (השמה), לא פריט במאגר. אם אותו שם מופיע בכמה שיעורים, הוסיפו \"lesson\" לצמצום",
    },
    ops: {
      add_topic: { fields: { name: "שם הנושא" }, note: "נוצר גם שיעור ריק \"שיעור 1\"" },
      rename_topic: { fields: { topic: "ref", name: "שם חדש" } },
      add_lesson: { fields: { title: "כותרת", topic: "ref (ברירת מחדל: הנושא הנוכחי)", goals: "מטרות (אופציונלי)" } },
      update_lesson: { fields: { lesson: "ref", topic_of_lesson: "ref לנושא, לצמצום כשכמה שיעורים באותו שם", title: "", goals: "", recap: "", move_to_topic: "ref", index: "מיקום בנושא", extension: "true = שיעור הרחבה (תופס שבוע, אפשר לדלג)", skipped: "true = דילוג: השיעור לא תופס שבוע בקצב" } },
      set_here: { fields: { lesson: "ref" }, note: "\"אנחנו כאן\": השיעור נקבע לשבוע הנוכחי, וכל השאר מתפרסים ממנו (שיעור לשבוע, בלי חופשות)" },
      auto_reveal: { fields: { on: "true/false" }, note: "חשיפה אוטומטית: מהשבוע הזה, כל שיעור נפתח לתלמידים בתחילת השבוע שלו" },
      apply_plan: { fields: { template: "ref לפריסה מהספרייה (מזהה או חלק מהשם)" }, note: "העתקה נקייה של נושאים, שיעורים ורקע למורה. ברצף חדש וריק מחליפה אותו; אחרת נוספת בסוף. רשימת הפריסות: ?action=plans" },
      delete_lesson: { fields: { lesson: "ref" }, note: "הפריטים נשארים אצל המורה ב\"שלי\"; הגשות תלמידים לשיעור נמחקות. לא למחוק בלי בקשה מפורשת" },
      open_lesson: { fields: { lesson: "ref", open: "true/false — פתיחת השיעור לתלמידים" } },
      add_links: { fields: { lesson: "ref", urls: "מערך כתובות (עד 30)", titles: "אופציונלי: אובייקט {\"<כתובת>\":\"כותרת\"} לשם וקישור יחד", index: "מיקום (אופציונלי)", ...itemFields }, note: "השדות של הפריט חלים על כל הפריטים שנוצרו בפעולה. כותרות של Canva וסרקוני לא נשלפות (האתרים חוסמים), ולכן כדאי לשלוח titles; אפשר גם update_item עם title אחר כך" },
      add_image: { fields: { lesson: "ref", data_url: "data:image/png|jpeg|webp|gif;base64,... עד 3MB", name: "שם", index: "", ...itemFields } },
      update_item: { fields: { item: "ref", lesson: "ref (לצמצום)", title: "כותרת חדשה", ...itemFields } },
      move_item: { fields: { item: "ref", lesson: "ref מקור (לצמצום)", to_lesson: "ref יעד", index: "מיקום (ברירת מחדל: סוף)" } },
      delete_item: { fields: { item: "ref", lesson: "ref (לצמצום)" }, note: "מסיר מהשיעור; הפריט נשאר אצל המורה" },
      add_general_links: { fields: { urls: "מערך כתובות", topic: "ref (אופציונלי)" }, note: "קישורים כלליים שלא שייכים לשיעור מסוים" },
    },
    results: {
      shape: "{ok:true, results:[{i, op, ok, ...מזהים שנוצרו}], summary:{ok, failed}}",
      failure: "{i, op, ok:false, code, error, candidates?}. codes: invalid | unknown_op | not_found | ambiguous | missing | rejected | server_error | skipped",
    },
    examples: {
      state: `curl -H "X-Key: rzf_..." "${api}?action=state"`,
      ops: `curl -X POST -H "X-Key: rzf_..." -H "Content-Type: application/json" "${api}?action=ops" -d '{"ops":[{"op":"add_topic","name":"שברים"},{"op":"add_lesson","title":"שבר כחלק משלם","topic":"שברים"},{"op":"add_links","lesson":"שבר כחלק משלם","urls":["https://example.com/video"],"type":"סרטון","phase":"הקניה","duration":"quarter"}]}'`,
      tag_existing: `{"ops":[{"op":"update_item","item":{"match":"סרטון פתיחה"},"phase":"הקניה","duration":"five","note":"להקרין בפתיחה"}]}`,
    },
    tips: [
      "התחילו ב-state כדי לראות מה כבר קיים, ואל תיצרו כפילויות.",
      "הקצב: שבוע = שיעור. ב-state לכל שיעור week (יום ראשון של השבוע שלו), ו-here_lesson הוא השיעור של השבוע הנוכחי. פריטי \"רקע\" (type note) הם הערות למורה מהפריסה, והתלמידים לא רואים אותם.",
      "אחרי כתיבה, בדקו את results. פעולה שנכשלה לא השפיעה על האחרות.",
      "הסוכן מטפל בתכנים ובצירים בלבד: אין לו גישה לתוצאות, להגשות או לפרטים של תלמידים, ומפתח סוכן לא פותח אף נתיב אחר באתר.",
      "הקבוצה והשיעורים שייכים למורה; הסוכן לא יכול לגשת למורים אחרים, לניהול או ליצירת מפתחות.",
    ],
  };
}

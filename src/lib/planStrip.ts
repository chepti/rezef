// פס איור בצד כל פריסה: לפי תחום הדעת, ובגוון שמתאים לגיל (א-ג, ד-ו, ז ומעלה).
const STRIP_KEYS: Array<[RegExp, string]> = [
  [/מדעי המחשב|מחשב/, "cs"],
  [/מדע|טכנולוג|פיזיקה|כימיה|ביולוגיה/, "science"],
  [/תנ"ך|תנך/, "tanakh"],
  [/תושב"ע|תושבע|משנה|תלמוד/, "toshba"],
  [/עברית|לשון/, "hebrew"],
  [/מתמטיקה|חשבון|גאומטריה/, "math"],
  [/אנגלית/, "english"],
  [/ערבית/, "arabic"],
  [/היסטוריה/, "history"],
  [/גאוגרפיה|גיאוגרפיה/, "geography"],
  [/ספרות/, "literature"],
  [/אזרחות|מולדת|חברה/, "civics"],
  [/אמנות|ציור|תיאטרון|קולנוע/, "art"],
  [/מוסיקה|מוזיקה/, "music"],
  [/חינוך גופני|ספורט/, "pe"],
];
export function stripFor(subject: string | null, grade: string | null): string {
  const key = STRIP_KEYS.find(([re]) => re.test(subject ?? ""))?.[1] ?? "culture";
  const n = "אבגדהוזחט".indexOf((grade ?? "").replace(/[^א-ט]/g, "")[0] ?? "") + 1;
  const band = n >= 7 ? "c" : n >= 4 ? "b" : "a";
  return `/plan-strips/${key}-${band}.jpg`;
}

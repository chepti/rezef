import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, KeyRound, LifeBuoy, LogIn, ShieldCheck, Users } from "lucide-react";
import DoodleField from "@/components/DoodleField";

export const metadata: Metadata = {
  title: "עזרה לתלמידים | הרצף של חומר פתוח",
  description: "איך נכנסים, מצטרפים לקבוצה, עובדים על שיעור ומגישים מטלה.",
};

const SECTIONS = [
  {
    icon: LogIn,
    tone: "bg-blue-soft text-blue-dark",
    title: "כניסה",
    body: [
      "נכנסים עם חשבון Google של בית הספר. חשבון פרטי (למשל gmail רגיל) לא מתאים.",
      "אם הכניסה לא עובדת: בודקים שמחוברים לחשבון הנכון בדפדפן, ומנסים שוב. אם עדיין לא מצליח, פונים למורה.",
    ],
  },
  {
    icon: KeyRound,
    tone: "bg-orange/15 text-orange",
    title: "הצטרפות לקבוצה",
    body: [
      "המורה שולחת קישור. לוחצים עליו, נכנסים עם Google, והקוד של הקבוצה כבר ממולא. נשאר רק לבחור כינוי.",
      "אפשר גם להזין קוד ידנית בדף הקבוצות שלי.",
      "בפעם הבאה שפותחים את הקישור או את הכתובת של הרצף, נכנסים ישר לקבוצה שלכם.",
    ],
  },
  {
    icon: Users,
    tone: "bg-green-600/15 text-green-700",
    title: "בתוך הקבוצה",
    body: [
      "בראש הדף יש עיגול לכל שיעור שהמורה פתחה. לוחצים על שיעור כדי לראות את הפריטים שלו.",
      "הפריט המובלט הוא נקודת ההתחלה המומלצת. לוחצים על פריט והוא נפתח בתוך הדף.",
      "כדי לחזור לשיעור לוחצים על הכפתור הכהה “חזרה לשיעור” בפינה הימנית למעלה, או על Esc.",
    ],
  },
  {
    icon: ClipboardCheck,
    tone: "bg-blue-soft text-blue-dark",
    title: "הגשת מטלה",
    body: [
      "בפריט שהוא מטלה יש פאנל “המטלה שלי” מימין. כותבים תשובה, מוסיפים קישור לעבודה, ומסמנים איך היה.",
      "לוחצים “הגשה”. אפשר לעדכן את ההגשה בכל זמן.",
      "אפשר לקפל את הפאנל כדי לראות את התוכן בגדול, ולפתוח אותו שוב מהלשונית הכתומה.",
      "המורה יכולה להשאיר משוב, והוא יופיע באותו פאנל.",
    ],
  },
  {
    icon: LifeBuoy,
    tone: "bg-coral/15 text-coral",
    title: "צריכים עזרה?",
    body: [
      "במטלה לוחצים “אני צריך/ה עזרה”, כותבים מה לא ברור, ולוחצים “הגשה”. הבקשה מגיעה למורה.",
      "כשהמורה מסמנת שהעניין טופל, תראו על כך הודעה. אם עדיין צריך עזרה, אפשר ללחוץ על הכפתור שם.",
    ],
  },
  {
    icon: ShieldCheck,
    tone: "bg-green-600/15 text-green-700",
    title: "פרטיות",
    body: ["אנחנו לא שומרים את השם או את כתובת המייל שלכם. בקבוצה מופיעים בכינוי שבחרתם, והמורה רואה אותו ויכולה לשנות אותו."],
  },
];

export default function StudentHelpPage() {
  return (
    <div className="relative overflow-hidden">
      <DoodleField />
      <div className="relative mx-auto flex max-w-3xl flex-col gap-4 px-5 py-10">
        <Link href="/s" className="btn btn-ghost self-start">
          <ArrowRight size={16} strokeWidth={2} /> חזרה
        </Link>
        <h1 className="text-3xl font-extrabold md:text-4xl">עזרה לתלמידים</h1>
        <p className="text-muted">הכול על הכניסה, ההצטרפות והעבודה ברצף.</p>
        {SECTIONS.map(({ icon: Icon, tone, title, body }) => (
          <section key={title} className="rounded-3xl border border-line bg-white/95 p-6 shadow-sm">
            <h2 className="mb-3 flex items-center gap-3 text-xl font-extrabold">
              <span className={`grid size-10 place-items-center rounded-full ${tone}`}>
                <Icon size={20} strokeWidth={2} />
              </span>
              {title}
            </h2>
            <ul className="space-y-2 leading-relaxed text-ink/90">
              {body.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

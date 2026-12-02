import type { Metadata } from "next";
import Link from "next/link";
import { Bot, ClipboardCheck, Compass, FolderPlus, Layers, MonitorPlay, Send, Share2, Sparkles, UsersRound, Wand2 } from "lucide-react";
import HelpActions from "@/components/HelpActions";
import { AGENT_SYSTEM_PROMPT } from "@/lib/agent-prompt";

export const metadata: Metadata = {
  title: "עזרה והדרכה | הרצף של חומר פתוח",
  description: "מדריך למורים: פותחים כיתה, בונים נושאים ושיעורים, גוררים פריטים מהמאגר, מציגים בכיתה ועוקבים אחרי התלמידים.",
};

// צילומי המסך נמצאים ב-public/help.
function Shot({ name, alt, caption }: { name: string; alt: string; caption?: string }) {
  return (
    <figure className="my-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/help/${name}.jpg`} alt={alt} loading="lazy" className="w-full rounded-2xl border border-line shadow-sm" />
      {caption && <figcaption className="mt-1.5 text-sm text-muted">{caption}</figcaption>}
    </figure>
  );
}

function Section({ id, icon, title, children }: { id: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-3xl border border-line bg-white p-6 shadow-sm md:p-8">
      <h2 className="mb-3 flex items-center gap-3 text-2xl font-extrabold">
        <span className="grid size-10 place-items-center rounded-full bg-blue-soft text-blue-dark">{icon}</span>
        {title}
      </h2>
      <div className="space-y-3 leading-relaxed text-ink/90">{children}</div>
    </section>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-2">
      {items.map((t, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-blue text-xs font-bold text-white">{i + 1}</span>
          <span>{t}</span>
        </li>
      ))}
    </ol>
  );
}

function Tip({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-blue-soft px-4 py-3 text-sm text-blue-dark">{children}</p>;
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-2xl border border-line bg-white px-5 py-3 open:shadow-sm">
      <summary className="cursor-pointer list-none font-bold marker:hidden">
        <span className="flex items-center justify-between gap-3">
          {q}
          <span className="text-blue transition group-open:rotate-45" aria-hidden>
            +
          </span>
        </span>
      </summary>
      <div className="mt-2 space-y-2 text-ink/85">{children}</div>
    </details>
  );
}

const TOC = [
  ["start", "התחלה מהירה"],
  ["group", "פותחים כיתה"],
  ["lessons", "נושאים ושיעורים"],
  ["items", "מדביקים פריטים"],
  ["warehouse", "המאגר והפרפרים"],
  ["html", "פעילות HTML והנחיה לבינה"],
  ["agent", "עובדים עם סוכן"],
  ["present", "מצב הצגה בכיתה"],
  ["students", "תלמידים ומטלות"],
  ["track", "מעקב אחרי התלמידים"],
  ["settings", "הגדרות ושיתוף"],
  ["publish", "פרסום לחומר פתוח"],
  ["faq", "שאלות נפוצות"],
] as const;

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <header className="mb-8">
        <h1 className="text-4xl font-extrabold">עזרה והדרכה</h1>
        <p className="mt-2 max-w-3xl text-lg text-muted">
          כל מה שצריך כדי להתחיל: פותחים כיתה, בונים נושאים ושיעורים, גוררים פריטים מהמאגר, מציגים בכיתה ועוקבים אחרי התלמידים.
        </p>
        <div className="mt-5">
          <HelpActions />
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[14rem_1fr] lg:items-start lg:gap-8">
        <nav aria-label="תוכן העניינים" className="mb-6 lg:sticky lg:top-6 lg:mb-0">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {TOC.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-full px-4 py-1.5 text-sm font-medium text-ink/80 transition hover:bg-blue-soft hover:text-blue-dark">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-6">
          <Section id="start" icon={<Compass size={20} strokeWidth={2} />} title="התחלה מהירה">
            <p>הרצף הוא לוח שבו בונים רצף שיעורים: נושאים, בתוך כל נושא שיעורים, ובתוך כל שיעור פריטים (קישורים, מצגות, תמונות, פעילויות). אחר כך מציגים בכיתה ופותחים לתלמידים.</p>
            <Steps
              items={[
                "פותחים קבוצה (כיתה) עם כיתה ותחום דעת.",
                "מוסיפים נושא ושיעורים.",
                "גוררים פריטים מהמאגר של חומר פתוח או מדביקים קישורים, תמונות וקוד.",
                "מציגים בכיתה במצב הצגה.",
                "שולחים לתלמידים את קוד הקבוצה, פותחים להם שיעורים ועוקבים אחרי ההגשות.",
              ]}
            />
            <Tip>בכניסה הראשונה לכל דף מופיע סיור קצר. אפשר להפעיל אותו שוב מכפתור הסימן שאלה בדף, או מהכפתורים שלמעלה.</Tip>
          </Section>

          <Section id="group" icon={<FolderPlus size={20} strokeWidth={2} />} title="פותחים כיתה">
            <Steps
              items={[
                "בדף \"הקבוצות שלי\" לוחצים \"קבוצה חדשה\".",
                "נותנים שם, בוחרים כיתה ותחום דעת, ואפשר להוסיף תגיות.",
                "לוחצים \"יצירה\". הקבוצה מופיעה כתיקייה.",
              ]}
            />
            <Shot name="dashboard" alt="דף הקבוצות עם תיקיית כיתה וטבעות סיכום" caption="כל קבוצה היא תיקייה: תלמידים, שיעורים פתוחים, הגשות ובקשות עזרה." />
            <Tip>הכיתה והתחום חשובים: הם קובעים מה המאגר מציע ואיך פריטים שתפרסמו מתויגים. אפשר לשנות אותם אחר כך בהגדרות הקבוצה.</Tip>
          </Section>

          <Section id="lessons" icon={<Layers size={20} strokeWidth={2} />} title="נושאים ושיעורים">
            <p>
              הלשוניות בראש הלוח הן <strong>נושאים</strong>. לחיצה על לשונית מציגה את השיעורים שלה, באותו צבע. לוחצים על שם הנושא הפעיל כדי לשנות אותו, ו&quot;נושא&quot; כדי להוסיף נושא.
            </p>
            <Steps
              items={[
                "\"שיעור חדש\" מוסיף שיעור בסוף הנושא. ממלאים לו שם.",
                "ציר העיגולים שמעל השיעורים מראה את כולם. עיגול מלא אומר שיש בשיעור פריטים, עיגול מקווקו אומר שהשיעור ריק, ותג ירוק קטן אומר שהוא פתוח לתלמידים.",
                "גוררים שיעור כדי לשנות את הסדר, או גוררים אותו על לשונית אחרת כדי להעביר אותו לנושא אחר.",
                "בתפריט שלוש הנקודות של השיעור אפשר גם למחוק שיעור שנוצר בטעות. הפריטים שבו נשארים אצלך ב\"שלי\".",
              ]}
            />
            <Shot name="board" alt="לוח הרצף: לשוניות נושאים, ציר שיעורים ושיעור עם פריטים" />
            <Shot name="lesson-menu" alt="תפריט פעולות השיעור: הסתרה מהתלמידים, הצגה בכיתה, פרסום כאוסף ומחיקה" caption="תפריט שלוש הנקודות של השיעור." />
            <p>
              <strong>קישורים כלליים</strong> הוא אזור סגור מתחת ללוח, לפריטים שמתאימים לכל הנושא ולא לשיעור מסוים (למשל מילון או ספר לימוד). גוררים אליו פריטים או פותחים אותו בלחיצה.
            </p>
          </Section>

          <Section id="items" icon={<Wand2 size={20} strokeWidth={2} />} title="מדביקים פריטים: קישור, תמונה או קוד HTML">
            <p>בתחתית כל שיעור יש שדה הדבקה. אפשר להדביק אליו (Ctrl+V) או לגרור אליו:</p>
            <ul className="list-disc space-y-1 ps-6">
              <li>
                <strong>קישור</strong>: יוטיוב, קנבה, מצגות ומסמכי גוגל, Genially, Wordwall, Padlet ועוד. כל פריט מקבל אוטומטית כותרת ותמונה ממוזערת, וקישורים שאפשר להטמיע נפתחים בתוך הרצף.
              </li>
              <li>
                <strong>תמונה</strong>: מדביקים מהלוח או לוחצים על אייקון התמונות להעלאה מהמחשב.
              </li>
              <li>
                <strong>קוד HTML</strong>: משחק, לומדה או סימולציה שבנתם עם בינה מלאכותית. מדביקים את כל הקוד, והוא נפתח כפעילות חיה. פירוט בהמשך.
              </li>
            </ul>
            <Shot name="paste" alt="שיעור עם שדה הדבקה וכפתורי תמונה, קישור וקוד" />
            <p>לוחצים על פריט כדי לפתוח אותו ולהגדיר:</p>
            <ul className="list-disc space-y-1 ps-6">
              <li>
                <strong>שלב</strong> בשיעור: הקניה, תרגול, הערכה, רקע או העשרה.
              </li>
              <li>
                <strong>משך</strong>: מחמש דקות ועד שני שיעורים. בשורת הפריט מופיע פס כתום בקצה, ובמצב הצגה הוא מזין את הטיימר.
              </li>
              <li>
                <strong>הערה</strong>: &quot;איך אשתמש בזה בשיעור?&quot;
              </li>
              <li>
                <strong>מטלה</strong>: מסמנים כדי שהתלמידים יגישו את הפריט (ראו &quot;תלמידים ומטלות&quot;).
              </li>
              <li>בתפריט שלוש הנקודות: שינוי שם, ופרסום בחומר פתוח.</li>
            </ul>
          </Section>

          <Section id="warehouse" icon={<Sparkles size={20} strokeWidth={2} />} title="המאגר והפרפרים">
            <p>
              מתחת ללוח יושב <strong>המאגר של חומר פתוח</strong>: כרטיסים (&quot;פרפרים&quot;) של חומרים מהאתר, מסודרים לפי הקשר לשם השיעור והנושא, ואז לפי כיתה, תחום ופופולריות. פריטים של מורים שעוקבים אחריהם מופיעים ראשונים. גוררים כרטיס אל שיעור והוא נכנס אליו.
            </p>
            <Shot name="warehouse" alt="המאגר: כרטיסי פרפרים ופאנל חיפוש וסינון" />
            <Steps
              items={[
                "חיפוש חופשי: מקלידים בשדה והמאגר מחפש רק את מה שהקלדתם.",
                "סינון: \"לפי הכיתה\" ו\"לפי התחום\" אפשר לשחרר כל אחד לחוד. אם הכיתה של הקבוצה צרה מדי, מבטלים רק אותה.",
                "כרטיס שרוצים לראות לפני הגרירה נפתח בלחיצה לתצוגה מקדימה.",
              ]}
            />
            <h3 className="pt-2 text-lg font-bold">מלמדים את ההצעות</h3>
            <p>
              קיבלתם הצעה שנשמעת דומה אבל לא קשורה (למשל &quot;קשר כימי&quot; שמחזיר גרף במתמטיקה)? גוררים אותה לעיגול המקווקו עם סמל המפה שבצד המאגר. היא נעלמת, ולא תחזור בחיפוש דומה. כשכמה מורים מסמנים אותה, היא נעלמת מכולם. ולהפך: פריט שגררתם לשיעור יעלה בהצעות לחיפוש דומה, וגם אצל מורים אחרים אם כמה מהם בחרו בו.
            </p>
            <Shot name="unrelated" alt="עיגול הלא-קשור בצד המאגר בזמן גרירה" />
          </Section>

          <Section id="html" icon={<Wand2 size={20} strokeWidth={2} />} title="פעילות HTML והנחיה לבינה">
            <p>
              אפשר לבקש מ-Gemini, Claude או ChatGPT לבנות משחק, לומדה או סימולציה כקובץ HTML אחד. מדביקים את הקוד בשדה ההדבקה (או בלחיצה על כפתור הקוד), והפעילות רצה בתוך השיעור, אצלך ואצל התלמידים.
            </p>
            <Shot name="html-dialog" alt="חלון פעילות HTML חיה עם כפתור העתקת ההנחיה לבינה" />
            <p>
              כדי שתקבלו <strong>נתונים</strong> על התלמידים (תשובות, מושגים, ציון), הפעילות צריכה &quot;שכבת דיווח&quot;. בחלון יש כפתור <strong>&quot;העתקת ההנחיה לבינה&quot;</strong>:
            </p>
            <Steps
              items={[
                "לוחצים על \"העתקת ההנחיה לבינה\".",
                "מדביקים אותה בשיחה עם הבינה שבנתה את הפעילות.",
                "הבינה מחזירה את אותו קוד עם שכבת דיווח. מחליפים את הקוד בחלון ולוחצים \"עדכון הקוד\".",
              ]}
            />
            <p>
              החלון מראה אם בקוד יש שכבת דיווח. בלעדיה נמדד רק זמן העבודה. ההנחיה דואגת שלא יאספו שם, כיתה או פרטי קשר, ושהקוד ימשיך לעבוד גם מחוץ לרצף. אפשר לקרוא אותה במלואה ב-
              <Link href="/skill" className="text-blue-dark underline">
                דף ההנחיה
              </Link>
              . אחרי שתלמידים עבדו, הכפתור &quot;נתוני שימוש&quot; בפריט מציג מי עבד, כמה זמן, הצלחה לפי מושג ותשובות פתוחות.
            </p>
          </Section>

          <Section id="agent" icon={<Bot size={20} strokeWidth={2} />} title="עובדים עם סוכן (בוט) במקביל">
            <p>
              סוכן בינה מלאכותית יכול לעבוד על הלוח לצידכם: להוסיף נושאים, שיעורים וקישורים, להעלות תמונות, לתייג כל פריט בסוג, שלב ומשך, ולכתוב הערות &quot;איך משתמשים בזה&quot;. אתם ממשיכים לעבוד בינתיים, ומרעננים את הלוח כדי לראות את התוצאות.
            </p>
            <ol className="list-decimal space-y-1 ps-6">
              <li>
                נכנסים ל<Link href="/agent" className="font-bold text-blue-dark underline">חיבור סוכן</Link> (בתפריט הפרופיל) ויוצרים מפתח. הוא מוצג פעם אחת, ואפשר לבטל אותו בכל רגע.
              </li>
              <li>מעתיקים את ההנחיה המוכנה, מדביקים אותה אצל הסוכן יחד עם המפתח, וכותבים לו את המשימה.</li>
              <li>הסוכן קורא את הלוח הקיים וכותב אליו בפעולות מרוכזות. כל פעולה מדווחת בנפרד, ואם שם לא חד-משמעי הוא מקבל רשימת מועמדים ולא מנחש.</li>
            </ol>
            <ul className="list-disc space-y-1 ps-6">
              <li>הסוכן עובד בשמכם ובהרשאות שלכם בלבד. הוא לא נכנס לאזור הניהול ולא יוצר מפתחות.</li>
              <li>אפשר לתת לו תיקייה (למשל קובץ עם רשימת קישורים או תמונות) ולבקש לארגן אותה בשיעורים.</li>
              <li>כדאי לבקש ממנו לא למחוק בלי לשאול.</li>
            </ul>
            <p className="font-bold">הנחיה להעתקה:</p>
            <pre dir="rtl" className="overflow-x-auto whitespace-pre-wrap rounded-2xl bg-page p-4 text-sm leading-relaxed">
              {AGENT_SYSTEM_PROMPT}
            </pre>
            <Tip>
              הסוכן מגלה לבד את כל הפעולות מהכתובת <span dir="ltr">/api/agent?action=help</span>. אין צורך להסביר לו את המבנה.
            </Tip>
          </Section>

          <Section id="present" icon={<MonitorPlay size={20} strokeWidth={2} />} title="מצב הצגה בכיתה">
            <p>
              בתפריט השיעור (או באייקון ההצגה שבראש השיעור) לוחצים <strong>&quot;הצגה בכיתה&quot;</strong>. המסך מציג פריט אחד בגדול, והכפתורים צפים בקצוות ומתעמעמים.
            </p>
            <Shot name="lesson-mode" alt="מצב שיעור: פריט במסך מלא עם סרגל וכלים" />
            <ul className="list-disc space-y-1 ps-6">
              <li>
                <strong>סרגל</strong>: רשימת הפריטים לפי הסדר, עם סימון &quot;הוצג&quot;.
              </li>
              <li>
                <strong>כלי כיתה</strong>: טיימר לפי המשך שהוגדר, קוביות, חלוקה לקבוצות, רשימת שמות ועוד. אפשר להצמיד כלי כדי שייפתח בכל שיעור.
              </li>
              <li>
                <strong>ציור על המסך</strong>, ושמירת הלוח לתלמידים. <strong>חושך</strong>: כיבוי זמני של המסך.
              </li>
              <li>זום להגדלה והקטנה, מסך מלא, ו&quot;סיום&quot; לחזרה ללוח.</li>
            </ul>
            <Tip>בכפתור הסימן שאלה בתוך מצב ההצגה יש סיור קצר על כל הכפתורים.</Tip>
          </Section>

          <Section id="students" icon={<UsersRound size={20} strokeWidth={2} />} title="תלמידים ומטלות">
            <Steps
              items={[
                "בראש הלוח מעתיקים את קוד הקבוצה ושולחים לתלמידים.",
                "התלמידים נכנסים בכתובת /s עם חשבון Google של בית הספר ומזינים את הקוד.",
                "בתפריט כל שיעור בוחרים \"פתיחה לתלמידים\". רק שיעורים פתוחים מופיעים אצלם.",
                "פריט שמסמנים כ\"מטלה\" נותן לתלמיד מקום להגיש.",
              ]}
            />
            <Shot name="student" alt="תצוגת תלמיד: שיעור עם מטלה ושדה הגשה" caption="תצוגת תלמיד: אפשר לראות אותה בעצמך מהכפתור &quot;תצוגת תלמיד&quot; בראש הלוח." />
            <p>
              בצד שלו התלמיד רואה את המטלה, כותב תשובה, מוסיף קישור לעבודה, מדרג &quot;איך היה לי&quot; (קל, בסדר, קשה) ויכול ללחוץ &quot;אני צריך/ה עזרה&quot;. הוא רואה אם ההגשה התקבלה, ומשוב קצר מהמורה.
            </p>
          </Section>

          <Section id="track" icon={<ClipboardCheck size={20} strokeWidth={2} />} title="מעקב אחרי התלמידים">
            <ul className="list-disc space-y-1 ps-6">
              <li>
                <strong>דשבורד הכניסה</strong>: לכל קבוצה כמה תלמידים, שיעורים פתוחים, הגשות ובקשות עזרה. עמודת &quot;במבט אחד&quot; מסכמת את כל הקבוצות.
              </li>
              <li>
                <strong>הגשות</strong>: ב&quot;צפייה בהגשות&quot; בפריט רואים כל תלמיד, מי ביקש עזרה (למעלה), מה כתב ומי עוד לא הגיש. כותבים לכל תלמיד משוב קצר.
              </li>
              <li>
                <strong>נתוני שימוש</strong> בפעילויות HTML: זמן עבודה, הצלחה לפי מושג ושאלות שקשה לתלמידים.
              </li>
              <li>
                <strong>תלמידים בקבוצה</strong>: רשימה לפי כינוי, עם עריכת כינוי והסרה.
              </li>
            </ul>
            <Shot name="submissions" alt="חלון הגשות עם משוב לתלמיד" />
          </Section>

          <Section id="settings" icon={<Share2 size={20} strokeWidth={2} />} title="הגדרות הקבוצה ושיתוף">
            <p>בסמל ההגדרות ליד שם הקבוצה: שם, כיתה, תחום דעת, תגיות, ניהול נושאים (שינוי שם, סדר, מחיקה).</p>
            <Shot name="settings" alt="הגדרות הקבוצה עם מתג שיתוף" />
            <Tip>
              <strong>מומלץ להפעיל &quot;שיתוף הרצף עם מורים אחרים&quot;.</strong> מורים אחרים יוכלו לעקוב אחריכם, והפריטים שלכם יוצעו להם כשהם בונים שיעורים. בתמורה תקבלו הצעות מהמורים שתעקבו אחריהם. התלמידים, ההגשות וההערות הפרטיות לא משותפים.
            </Tip>
            <p>
              בדף <Link href="/teachers" className="text-blue-dark underline">מורים</Link> אפשר לחפש מורים ששיתפו, ללחוץ &quot;מעקב&quot; ולבחור מתי להציע פריטים שלהם: תמיד, רק בתחום או רק בכיתה מסוימים.
            </p>
          </Section>

          <Section id="publish" icon={<Send size={20} strokeWidth={2} />} title="פרסום לחומר פתוח ישירות מהרצף">
            <ul className="list-disc space-y-1 ps-6">
              <li>
                <strong>פריט</strong>: בתפריט שלוש הנקודות של הפריט, &quot;פרסום בחומר פתוח&quot;. הטופס מתמלא מראש, והפריט נשלח לבדיקה ויופיע באתר אחרי אישור.
              </li>
              <li>
                <strong>שיעור שלם כאוסף</strong>: בתפריט השיעור, &quot;פרסום כאוסף בחומר פתוח&quot;. בוחרים אילו פריטים להכליל, כותבים לכל אחד איך משתמשים בו, והאוסף נוצר. פרסום חוזר מעדכן את אותו אוסף.
              </li>
            </ul>
            <Shot name="publish" alt="חלון פרסום פריט בחומר פתוח" />
          </Section>

          <section id="faq" className="scroll-mt-24">
            <h2 className="mb-4 text-2xl font-extrabold">שאלות נפוצות</h2>
            <div className="space-y-3">
              <Faq q="התלמידים לא רואים את השיעור">
                <p>רק שיעורים שנפתחו לתלמידים מוצגים להם. בתפריט שלוש הנקודות של השיעור בוחרים &quot;פתיחה לתלמידים&quot;. ודאו שהתלמיד נכנס עם חשבון בית הספר והזין את הקוד של הקבוצה.</p>
              </Faq>
              <Faq q="פריט לא נפתח בתוך הרצף">
                <p>אתרים מסוימים חוסמים הטמעה. הפריט עדיין נשמר, ונפתח בלחיצה בלשונית נפרדת. קישורים מיוטיוב, קנבה, גוגל ועוד נפתחים בפנים.</p>
              </Faq>
              <Faq q="מחקתי שיעור בטעות">
                <p>המחיקה אינה ניתנת לביטול. הפריטים שהיו בשיעור נשארים ב&quot;שלי&quot; במאגר, וניתן לגרור אותם שוב. הגשות תלמידים לשיעור נמחקות.</p>
              </Faq>
              <Faq q="ההצעות במאגר לא קשורות">
                <p>גוררים אותן לעיגול &quot;לא קשור&quot;, ומשחררים את הסינון לפי כיתה או תחום אם צריך. עם הזמן ההצעות משתפרות, גם בזכות מורים אחרים.</p>
              </Faq>
              <Faq q="מה רואים התלמידים בפעילות HTML?">
                <p>התלמיד רואה את הפעילות עצמה ושורה שמסבירה שהמורה רואה את זמן העבודה והתשובות. הפעילות רצה בסביבה מבודדת ולא ניגשת לפרטים אחרים שלו.</p>
              </Faq>
              <Faq q="מי רואה את הרצף שלי?">
                <p>רק אתם, עד שתפעילו שיתוף בהגדרות הקבוצה. גם אז נחשפים הנושאים, השיעורים והפריטים, ולא התלמידים, ההגשות וההערות הפרטיות.</p>
              </Faq>
              <Faq q="איך משנים כיתה או תחום של קבוצה קיימת?">
                <p>בסמל ההגדרות ליד שם הקבוצה.</p>
              </Faq>
            </div>
          </section>

          <p className="pt-2 text-center text-sm text-muted">
            לא מצאתם תשובה?{" "}
            <a className="text-blue-dark underline" href={`mailto:chepti@gmail.com?subject=${encodeURIComponent("שאלה: הרצף של חומר פתוח")}`}>
              כתבו לנו
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

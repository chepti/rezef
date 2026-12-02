import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "מדיניות פרטיות | הרצף של חומר פתוח",
  description: "איזה מידע נאסף על מורים ותלמידים ב״הרצף של חומר פתוח״ (The Rezef by Open Stuff), למה, ואיך מוחקים אותו.",
};

const CONTACT = "chepti@gmail.com";

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-8 text-2xl font-extrabold">{children}</h2>;
}

function Ul({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 ps-6">
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  );
}

export default function PrivacyPolicy() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-10 leading-relaxed text-ink/90">
      <h1 className="text-4xl font-extrabold text-ink">מדיניות פרטיות</h1>
      <p className="mt-2 text-muted">
        האפליקציה: <strong>הרצף של חומר פתוח</strong> (The Rezef by Open Stuff), בכתובת rezef.openstuff.co.il. עדכון אחרון: 2 בדצמבר 2026.
      </p>

      <H>מי אנחנו</H>
      <p>
        הרצף של חומר פתוח הוא כלי חינמי למורים: מארגנים שיעורים ברצף, מציגים אותם בכיתה, ופותחים אותם לתלמידים כדי שיצפו בחומרים ויגישו מטלות. הכלי מופעל על ידי חולמים תקשוב (
        <a className="text-blue-dark underline" href="https://chepti.com">
          chepti.com
        </a>
        ) כחלק מקהילת חומר פתוח (
        <a className="text-blue-dark underline" href="https://openstuff.co.il">
          openstuff.co.il
        </a>
        ). לשאלות ולבקשות בנושא פרטיות: <a className="text-blue-dark underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <H>מה נאסף על תלמידים</H>
      <p>תלמידים נכנסים עם חשבון Google של בית הספר. אנחנו שומרים את המינימום הנדרש:</p>
      <Ul
        items={[
          <>מזהה החשבון של Google (מחרוזת אקראית) והדומיין של בית הספר, למשל school.org.il. <strong>לא נשמרים שם התלמיד וכתובת המייל שלו.</strong></>,
          "כינוי שהתלמיד בוחר לעצמו בכל קבוצה (המורה יכולה לערוך אותו). מומלץ לא להשתמש בשם מלא.",
          "מה שהתלמיד מגיש במטלה: תשובה בטקסט, קישור לעבודה, דירוג של רמת הקושי ובקשת עזרה, וכן משוב שהמורה כתבה לו.",
          "סימון פרטי של פריטים שכבר צפה בהם.",
          "בפעילויות אינטראקטיביות שהמורה הוסיפה: זמן עבודה פעיל, התשובות שנתן והציון, כדי שהמורה תראה איך הכיתה מתקדמת.",
        ]}
      />
      <p className="mt-3">
        מתוך חשבון Google אנחנו מבקשים רק את ההרשאות הבסיסיות (<span dir="ltr">openid, email</span>), כדי לזהות את התלמיד ולוודא שהוא מדומיין של מוסד חינוכי מורשה. איננו ניגשים ל-Gmail, ל-Drive, ללוח השנה או לכל מידע אחר בחשבון.
      </p>

      <H>מה נאסף על מורים</H>
      <Ul
        items={[
          "זהות המורה מחשבון חומר פתוח (שם תצוגה ומזהה), לצורך כניסה וקישור לחומרים שפרסמה.",
          "התוכן שהמורה בונה: קבוצות, נושאים, שיעורים, הקישורים והקבצים שהוסיפה, הערות, ולוח שנה של אירועים.",
          "סימונים שהמורה עושה בהצעות החיפוש (למשל שפריט אינו קשור), כדי לשפר את ההצעות.",
        ]}
      />

      <H>למה אנחנו משתמשים במידע</H>
      <Ul
        items={[
          "להציג לתלמיד רק את השיעורים שהמורה פתחה לו, ולשמור את ההגשות שלו.",
          "לאפשר למורה לראות מי הגיש, מי ביקש עזרה ואיך הכיתה מתקדמת, ולתת משוב.",
          "לתפעל את השירות ולתקן תקלות.",
        ]}
      />
      <p className="mt-3">
        השימוש במידע שמתקבל מ-Google מוגבל להזדהות בלבד, ועומד במדיניות ה-Google API Services User Data Policy, כולל דרישות ה-Limited Use. איננו משתמשים במידע לפרסום, לא בונים ממנו פרופילים, ולא מוכרים אותו.
      </p>

      <H>שיתוף מידע</H>
      <p>
        איננו מוכרים או מעבירים מידע אישי לגורמים מסחריים. תלמיד נראה רק למורה של הקבוצה שאליה הצטרף. ספקי התשתית שמאחסנים את המידע (שרת האירוח של השירות, ושירות שליחת דוא״ל למורים) מעבדים אותו עבורנו ולא לצרכים שלהם. נחשוף מידע רק אם חוק או צו שיפוטי מחייבים זאת.
      </p>

      <H>עוגיות</H>
      <p>
        אנחנו משתמשים רק בעוגיות הכרחיות לכניסה (שמירת ההתחברות של המורה או התלמיד, ומזהה זמני בזמן ההתחברות עם Google). אין עוגיות פרסום, מעקב או ניתוח של צד שלישי.
      </p>

      <H>אבטחה</H>
      <p>
        התקשורת מוצפנת (HTTPS), הגישה לנתוני קבוצה מותרת רק למורה שלה ולתלמידים שהצטרפו אליה, וסיסמאות או מפתחות אינם נשמרים בקוד. אף מערכת אינה חסינה לגמרי, ולכן אנחנו שומרים רק את המינימום הנדרש.
      </p>

      <H>שמירה ומחיקה</H>
      <Ul
        items={[
          "מידע התלמיד נשמר כל עוד הוא חבר בקבוצה, ונמחק יחד עם הקבוצה כשהמורה מוחקת אותה.",
          <>תלמיד, הורה או מורה יכולים לבקש בכל עת לעיין במידע, לתקן אותו או למחוק אותו: פנו אלינו ב-<a className="text-blue-dark underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>, ונטפל בבקשה בתוך זמן סביר.</>,
        ]}
      />

      <H>ילדים</H>
      <p>
        השירות מיועד לשימוש בהנחיית מורה, במסגרת בית הספר. תלמידים נכנסים רק דרך חשבון בית ספר ורק אחרי שהמורה נתנה להם את קוד הקבוצה. מומלץ שהמורה תיידע את ההורים על השימוש בכלי בהתאם למדיניות בית הספר.
      </p>

      <H>שינויים במדיניות</H>
      <p>אם נשנה את המדיניות, נעדכן את העמוד הזה ואת תאריך העדכון בראשו.</p>

      <section lang="en" dir="ltr" className="mt-10 rounded-3xl border border-line bg-white p-6">
        <h2 className="mb-2 text-xl font-extrabold">Summary in English</h2>
        <p>
          <strong>The Rezef by Open Stuff</strong> (rezef.openstuff.co.il) is a free tool for teachers to organize lessons into a sequence and share them with students. Students sign in with their
          school Google account. We request only the <code>openid</code> and <code>email</code> scopes, to identify the student and check that the school domain is allowed.
        </p>
        <p className="mt-2">
          We store: an opaque Google account ID and the school email domain (not the student&apos;s name or email address), a nickname the student chooses, the work they submit to assignments, their
          private &quot;seen&quot; marks, and activity results for interactive exercises their teacher added. Students are visible only to the teacher of the group they joined. We do not sell data, do not
          show ads, do not use third-party tracking, and use Google user data only for sign-in, in line with the Google API Services User Data Policy including its Limited Use requirements. Only
          essential cookies are used.
        </p>
        <p className="mt-2">
          Data is kept while the student is a member of a group and is deleted when the teacher deletes the group. To access, correct or delete data, contact{" "}
          <a className="underline" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
          .
        </p>
      </section>

      <p className="mt-8">
        <Link href="/" className="text-blue-dark underline">
          חזרה להרצף של חומר פתוח
        </Link>
      </p>
    </article>
  );
}

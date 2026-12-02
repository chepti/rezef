import { type NextRequest } from "next/server";
import { groupContext, usedPostIds } from "@/lib/board";
import { HttpError } from "@/lib/session";
import { numId, withTeacher } from "@/lib/http";
import { searchOpenstuff } from "@/lib/openstuff";
import { boostedPostIds, hiddenPostIds } from "@/lib/relevance";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  return withTeacher(async (teacher) => {
    const ctx = await groupContext(numId(sp.get("group") ?? ""), teacher.id);
    const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
    const q = sp.get("q") ?? "";
    const topic = sp.get("topic") ?? "";
    // פריטים שסומנו "לא קשור" להקשר הזה (על ידי המורה, או על ידי כמה מורים) מדולגים כמו פריטים שכבר ברצף.
    const hidden = await hiddenPostIds(teacher.id, `${q} ${topic}`).catch(() => []);
    const used = await usedPostIds(ctx.id);
    try {
      // boost=1: מה שהמורה (או כמה מורים) בחרו בהקשר דומה. חוזר ראשון, בלי סינון כיתה ותחום.
      if (sp.get("boost") === "1") {
        const ids = await boostedPostIds(teacher.id, `${q} ${topic}`, [...used, ...hidden]).catch(() => []);
        if (ids.length === 0) return { total: 0, cards: [] };
        return await searchOpenstuff({ include: ids, page, exclude: used });
      }
      // ברירת מחדל: לפי הכיתה והתחום של הקבוצה. all=1 פותח את כל המאגר; noClass/noSubject משחררים סינון אחד בלבד.
      const all = sp.get("all") === "1";
      return await searchOpenstuff({
        q,
        className: all || sp.get("noClass") === "1" ? null : ctx.className,
        subjectName: all || sp.get("noSubject") === "1" ? null : ctx.subjectName,
        page,
        // related=1: פריטים שקשורים לשם השיעור ולשם הנושא (מספיק שמילה אחת מופיעה).
        related: sp.get("related") === "1",
        topic,
        exclude: [...new Set([...used, ...hidden])],
      });
    } catch {
      throw new HttpError(502, "חומר פתוח לא ענה כרגע");
    }
  });
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";

// כפתור העזרה בהדר: בעמודי התלמידים מוביל למדריך לתלמידים, ובשאר העמודים למדריך למורים.
export default function HelpLink() {
  const path = usePathname();
  const student = path === "/s" || path.startsWith("/s/");
  return (
    <Link
      href={student ? "/s/help" : "/help"}
      className="btn btn-ghost !py-1.5"
      data-tip-pos="below"
      data-tip={student ? "איך נכנסים, מצטרפים ומגישים" : "מדריך, שאלות נפוצות וסיור מודרך"}
      aria-label="עזרה"
    >
      <CircleHelp size={18} strokeWidth={2} /> עזרה
    </Link>
  );
}

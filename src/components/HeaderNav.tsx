"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarRange, LayoutGrid } from "lucide-react";

// ניווט ראשי: הכיתות שלי (הקבוצות) ופריסות שנתיות.
const ITEMS = [
  { href: "/plans", label: "פריסות", icon: CalendarRange, active: (p: string) => p.startsWith("/plans") },
  { href: "/", label: "הכיתות שלי", icon: LayoutGrid, active: (p: string) => p === "/" || p.startsWith("/g/") },
];

export default function HeaderNav() {
  const path = usePathname();
  // בעמודי התלמידים אין ניווט של מורים (פריסות, הכיתות שלי).
  if (path === "/s" || path.startsWith("/s/")) return null;
  return (
    <nav aria-label="ניווט ראשי" className="flex items-center gap-1.5">
      {[...ITEMS].reverse().map(({ href, label, icon: Icon, active }) => (
        <Link
          key={href}
          href={href}
          aria-current={active(path) ? "page" : undefined}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${active(path) ? "bg-blue-soft text-blue-dark" : "text-muted hover:bg-page"}`}
        >
          <Icon size={16} strokeWidth={2} /> {label}
        </Link>
      ))}
    </nav>
  );
}

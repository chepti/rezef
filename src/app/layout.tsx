import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CircleHelp, MessageSquare } from "lucide-react";
import { Rubik } from "next/font/google";
import HeaderAuth from "@/components/HeaderAuth";
import { DialogProvider } from "@/components/dialog";
import HeaderNav from "@/components/HeaderNav";
import "./globals.css";

const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["hebrew", "latin"],
  weight: ["300", "400", "500", "700", "800"],
});

export const metadata: Metadata = {
  title: "הרצף של חומר פתוח",
  description: "מארגנים שיעורים ברצף, בקלות.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${rubik.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <DialogProvider>
        <header className="bg-white border-b border-line">
          <div className="mx-auto max-w-7xl px-5 py-2 flex items-center gap-4">
            <Link href="/" className="flex items-center gap-3" aria-label="הרצף של חומר פתוח">
              <Image src="/logo.png" alt="חומר פתוח" width={96} height={48} priority />
              <span className="text-3xl font-extrabold leading-none tracking-tight">הרצף</span>
            </Link>
            <span className="rounded-full bg-coral/15 px-2.5 py-0.5 text-xs font-bold tracking-wider text-coral" data-tip="המערכת בשלבי פיתוח: נשמח לשמוע מה עובד ומה לא" data-tip-pos="below">
              BETA
            </span>
            <Suspense fallback={null}>
              <HeaderNav />
            </Suspense>
            <div className="ms-auto flex items-center gap-3">
              <Link href="/help" className="btn btn-ghost !py-1.5" data-tip-pos="below" data-tip="מדריך, שאלות נפוצות וסיור מודרך" aria-label="עזרה">
                <CircleHelp size={18} strokeWidth={2} /> עזרה
              </Link>
              <Suspense fallback={<span className="h-9 w-24" aria-hidden />}>
                <HeaderAuth />
              </Suspense>
            </div>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        {/* פס משוב מוצמד לתחתית המסך, דק, כדי לא לתפוס מקום מהתוכן */}
        <footer className="sticky bottom-0 z-40 border-t border-line bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-5 py-1">
            <Link href="/privacy-policy" className="btn btn-ghost whitespace-nowrap !py-1 text-sm">
              <span className="hidden sm:inline">הרצף של חומר פתוח · </span>מדיניות פרטיות
            </Link>
            <a
              href={`mailto:chepti@gmail.com?subject=${encodeURIComponent("משוב: הרצף של חומר פתוח")}`}
              className="btn btn-ghost !py-1 text-sm"
              data-tip="נשמח לשמוע: מה עובד ומה מפריע"
            >
              <MessageSquare size={15} strokeWidth={2} /> משוב
            </a>
          </div>
        </footer>
        </DialogProvider>
      </body>
    </html>
  );
}

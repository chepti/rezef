import type { Metadata } from "next";
import { Suspense } from "react";
import PlansCatalog from "@/components/PlansCatalog";

export const metadata: Metadata = { title: "פריסות שנתיות | הרצף של חומר פתוח" };

export default function PlansPage() {
  return (
    <Suspense fallback={<div className="p-10 text-muted">טוענים…</div>}>
      <PlansCatalog />
    </Suspense>
  );
}

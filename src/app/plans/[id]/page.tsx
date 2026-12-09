import { Suspense } from "react";
import PlanView from "@/components/PlanView";

async function Loader({ params }: { params: PageProps<"/plans/[id]">["params"] }) {
  const { id } = await params;
  return <PlanView planId={Number(id)} />;
}

export default function PlanPage(props: PageProps<"/plans/[id]">) {
  return (
    <Suspense fallback={<div className="p-10 text-muted">טוענים…</div>}>
      <Loader params={props.params} />
    </Suspense>
  );
}

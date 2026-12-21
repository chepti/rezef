import { Suspense } from "react";
import Overview from "@/components/Overview";

async function Loader({ params }: { params: PageProps<"/g/[id]/overview">["params"] }) {
  const { id } = await params;
  return <Overview groupId={Number(id)} />;
}

export default function OverviewPage(props: PageProps<"/g/[id]/overview">) {
  return (
    <Suspense fallback={<div className="p-10 text-muted">טוענים…</div>}>
      <Loader params={props.params} />
    </Suspense>
  );
}

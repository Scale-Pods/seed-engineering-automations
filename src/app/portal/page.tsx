import { Suspense } from "react";
import { requireRepo } from "@/components/shell/server";
import { Tower, TowerHead } from "@/components/tower/Tower";
import { PageSkeleton } from "@/components/ui/bits";
import { resolveRange } from "@/lib/dates";

export default function ControlTower(props: PageProps<"/portal">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/portal">["searchParams"] }) {
  const r = await requireRepo();
  const sp = await searchParams;
  return (
    <>
      <TowerHead r={r} />
      <Tower r={r} range={resolveRange(sp, r.today)} />
    </>
  );
}

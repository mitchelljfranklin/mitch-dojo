import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.Filters widths={["w-56", "w-40", "w-40", "w-40"]} />
      <PageSkeleton.Cards count={6} height="h-40" />
    </PageSkeleton>
  );
}

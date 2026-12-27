import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.Filters widths={["w-64"]} />
      <PageSkeleton.Cards count={4} height="h-32" />
    </PageSkeleton>
  );
}

import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.Cards count={2} height="h-48" />
    </PageSkeleton>
  );
}

import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.StatCards count={5} />
      <PageSkeleton.Cards count={3} height="h-48" />
    </PageSkeleton>
  );
}

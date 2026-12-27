import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Breadcrumbs />
      <PageSkeleton.Header />
      <PageSkeleton.StatCards count={4} />
      <PageSkeleton.Cards count={2} height="h-72" />
    </PageSkeleton>
  );
}

import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Breadcrumbs />
      <PageSkeleton.Header />
      <PageSkeleton.Cards count={2} height="h-64" />
    </PageSkeleton>
  );
}

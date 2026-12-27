import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Breadcrumbs />
      <PageSkeleton.Header />
      <PageSkeleton.FormCard inputRows={6} />
    </PageSkeleton>
  );
}

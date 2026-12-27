import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Breadcrumbs />
      <PageSkeleton.Header />
      <PageSkeleton.Table />
    </PageSkeleton>
  );
}

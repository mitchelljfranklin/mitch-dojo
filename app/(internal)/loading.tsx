import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.Filters />
      <PageSkeleton.Table />
    </PageSkeleton>
  );
}

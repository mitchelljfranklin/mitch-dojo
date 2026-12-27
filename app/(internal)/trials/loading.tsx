import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.StatCards count={3} />
      <PageSkeleton.Table />
    </PageSkeleton>
  );
}

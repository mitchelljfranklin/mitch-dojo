import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <div className="grid gap-6 lg:grid-cols-2">
        <PageSkeleton.Content height="h-56" />
        <PageSkeleton.Content height="h-72" />
      </div>
    </PageSkeleton>
  );
}

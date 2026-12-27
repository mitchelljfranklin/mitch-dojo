import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
      <PageSkeleton>
        <PageSkeleton.Header />
        <div className="grid gap-4 lg:grid-cols-2">
          <PageSkeleton.Content height="h-40" />
          <PageSkeleton.Content height="h-40" />
          <PageSkeleton.Content height="h-48" />
          <PageSkeleton.Content height="h-48" />
        </div>
      </PageSkeleton>
    </div>
  );
}

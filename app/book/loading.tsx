import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
      <PageSkeleton>
        <PageSkeleton.Content height="h-16" />
        <div className="grid gap-6 lg:grid-cols-2">
          <PageSkeleton.Content height="h-56" />
          <PageSkeleton.Content height="h-96" />
        </div>
      </PageSkeleton>
    </div>
  );
}

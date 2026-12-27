import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-lg p-4 sm:p-6">
      <PageSkeleton>
        <PageSkeleton.Content height="h-16" />
        <PageSkeleton.Content height="h-72" />
      </PageSkeleton>
    </div>
  );
}

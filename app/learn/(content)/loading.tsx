import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl p-4">
      <PageSkeleton>
        <PageSkeleton.Header />
        <PageSkeleton.Content height="h-72" />
      </PageSkeleton>
    </div>
  );
}

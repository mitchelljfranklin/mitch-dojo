import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <div className="mx-auto my-auto w-full max-w-md">
      <PageSkeleton>
        <PageSkeleton.Content height="h-24" />
        <PageSkeleton.Content height="h-56" />
      </PageSkeleton>
    </div>
  );
}

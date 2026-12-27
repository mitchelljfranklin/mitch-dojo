import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Title width="w-32" />
      <PageSkeleton.Subtitle width="w-48" />
      <div className="grid gap-4 sm:max-w-xl">
        {[...Array(3)].map((_, index) => (
          <PageSkeleton.Content key={index} height="h-40" />
        ))}
      </div>
    </PageSkeleton>
  );
}

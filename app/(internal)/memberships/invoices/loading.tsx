import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Breadcrumbs />
      <PageSkeleton.Header />
      <PageSkeleton.Filters widths={["w-48", "w-40", "w-40"]} />
      <PageSkeleton.Table />
    </PageSkeleton>
  );
}

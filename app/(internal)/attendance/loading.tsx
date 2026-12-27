import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.Filters widths={["w-64", "w-40", "w-40", "w-36"]} />
      <PageSkeleton.Table />
    </PageSkeleton>
  );
}

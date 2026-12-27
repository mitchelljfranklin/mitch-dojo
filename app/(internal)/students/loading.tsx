import { PageSkeleton } from "@/components/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <PageSkeleton.Header />
      <PageSkeleton.Filters widths={["w-56", "w-36", "w-44", "w-44"]} />
      <PageSkeleton.Table />
    </PageSkeleton>
  );
}

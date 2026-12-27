"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ListPager } from "@/components/list-pager";
import { updateQueryString } from "@/lib/query-string";

// URL-driven wrapper around ListPager for server-paged lists: keeps every other
// query parameter and drops the page parameter at page 1.
export function UrlListPager({
  page,
  totalPages,
}: {
  page: number;
  totalPages: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentQuery = searchParams.toString();

  return (
    <ListPager
      page={page}
      totalPages={totalPages}
      onPageChange={(next) => {
        const queryString = updateQueryString(currentQuery, {
          page: next > 1 ? String(next) : null,
        });
        router.push(queryString ? `${pathname}?${queryString}` : pathname);
      }}
    />
  );
}

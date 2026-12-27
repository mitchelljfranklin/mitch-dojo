"use client";

import { Suspense, useState } from "react";

import { ListPager } from "@/components/list-pager";
import { Pagination } from "@/components/pagination";

export function StyleGuidePagerSample() {
  const [page, setPage] = useState(1);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-muted-foreground text-sm">Page {page} of 3</span>
        <ListPager page={page} totalPages={3} onPageChange={setPage} />
      </div>
      <Suspense fallback={<div className="h-9" />}>
        <Pagination
          page={page}
          pageSize={10}
          totalCount={24}
          itemLabel="students"
          onPageChange={setPage}
        />
      </Suspense>
    </div>
  );
}

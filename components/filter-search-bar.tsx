import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/filter-bar";

export function FilterSearchBar({
  search,
  buttonLabel,
  trailing,
}: {
  search: ReactNode;
  buttonLabel: string;
  trailing?: ReactNode;
}) {
  return (
    <FilterBar trailing={trailing}>
      {search}
      <Button type="submit" variant="outline" size="sm">
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {buttonLabel}
      </Button>
    </FilterBar>
  );
}

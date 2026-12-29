import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export async function LearningSearchForm() {
  const translate = await getTranslations("LearningUI.search");
  return (
    <form
      action="/learn/search"
      method="get"
      role="search"
      className="mb-2 flex items-center gap-1"
    >
      <Input
        type="search"
        name="q"
        maxLength={100}
        aria-label={translate("label")}
        placeholder={translate("placeholder")}
        className="h-8 min-w-0 text-sm"
      />
      <Button
        type="submit"
        size="icon-sm"
        variant="outline"
        aria-label={translate("submit")}
      >
        <Search className="size-4" aria-hidden="true" />
      </Button>
    </form>
  );
}

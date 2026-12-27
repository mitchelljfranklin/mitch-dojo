"use client";

import { useTranslations } from "next-intl";

import { RouteError } from "@/components/route-error";

export default function MembershipsErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const translate = useTranslations("Errors");
  return (
    <RouteError
      title={translate("title")}
      description={translate("description")}
      retryLabel={translate("tryAgain")}
      error={error}
      reset={reset}
    />
  );
}

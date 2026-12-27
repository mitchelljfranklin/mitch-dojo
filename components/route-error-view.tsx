"use client";

import { useTranslations } from "next-intl";

import { RouteError } from "@/components/route-error";

export function RouteErrorView({
  error,
  reset,
  fullHeight = false,
  className,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  fullHeight?: boolean;
  className?: string;
}) {
  const translate = useTranslations("Errors");
  return (
    <RouteError
      title={translate("title")}
      description={translate("description")}
      retryLabel={translate("tryAgain")}
      error={error}
      reset={reset}
      fullHeight={fullHeight}
      className={className}
    />
  );
}

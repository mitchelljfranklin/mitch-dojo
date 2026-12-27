"use client";

import { RouteErrorView } from "@/components/route-error-view";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div id="main-content">
      <RouteErrorView error={error} reset={reset} fullHeight />
    </div>
  );
}

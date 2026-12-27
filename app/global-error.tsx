"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error(
      "Global error boundary caught:",
      error.message,
      error.digest ? `(digest: ${error.digest})` : "",
    );
  }, [error]);

  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body className="bg-background text-foreground min-h-svh antialiased">
        <main
          id="main-content"
          className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center"
        >
          <h1 className="text-2xl font-semibold tracking-tight">
            Something went wrong
          </h1>
          <p className="text-muted-foreground max-w-md text-sm">
            A critical error occurred. Please try again or contact support.
          </p>
          {error.digest ? (
            <p className="text-muted-foreground font-mono text-xs select-all">
              Error reference: {error.digest}
            </p>
          ) : null}
          <Button onClick={() => window.location.reload()}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </main>
      </body>
    </html>
  );
}

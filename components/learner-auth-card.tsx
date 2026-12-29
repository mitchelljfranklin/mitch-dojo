import type { ReactNode } from "react";

import { SectionCard } from "@/components/section-card";

export function LearnerAuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto my-auto w-full max-w-md">
      <SectionCard
        header={
          <div className="border-border/60 border-b px-6 py-4">
            <h1 className="text-lg font-semibold tracking-tight" dir="auto">
              {title}
            </h1>
            {description ? (
              <p className="text-muted-foreground mt-0.5 text-sm" dir="auto">
                {description}
              </p>
            ) : null}
          </div>
        }
      >
        {children}
      </SectionCard>
    </div>
  );
}

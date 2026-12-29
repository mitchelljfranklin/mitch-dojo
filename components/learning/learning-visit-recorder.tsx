"use client";

import { useEffect } from "react";

import { recordLearningPageVisitAction } from "@/lib/actions/learning";

export function LearningVisitRecorder({ pageId }: { pageId: string }) {
  useEffect(() => {
    void recordLearningPageVisitAction(pageId).catch(() => undefined);
  }, [pageId]);
  return null;
}

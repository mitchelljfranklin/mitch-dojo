"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type LearningEditorSaveState = {
  pending: boolean;
  setPending: (pending: boolean) => void;
};

const LearningEditorSaveContext = createContext<LearningEditorSaveState | null>(
  null,
);

export function LearningEditorSaveProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const value = useMemo(() => ({ pending, setPending }), [pending]);
  return (
    <LearningEditorSaveContext.Provider value={value}>
      {children}
    </LearningEditorSaveContext.Provider>
  );
}

export function useLearningEditorSaveState(): LearningEditorSaveState {
  const context = useContext(LearningEditorSaveContext);
  if (!context) {
    throw new Error(
      "useLearningEditorSaveState must be used inside LearningEditorSaveProvider",
    );
  }
  return context;
}

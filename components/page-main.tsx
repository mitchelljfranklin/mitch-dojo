"use client";

import { usePathname } from "next/navigation";

import {
  resolvePageWidth,
  WIDTH_CLASSES,
  type PageWidth,
} from "@/lib/page-width";

export function PageMain({
  pageWidth,
  children,
}: {
  pageWidth: PageWidth;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const resolved = resolvePageWidth(pageWidth, pathname);

  return (
    <main id="main-content" className={`flex-1 p-6 ${WIDTH_CLASSES[resolved]}`}>
      {children}
    </main>
  );
}

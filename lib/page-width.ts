export type PageWidth = "constrained" | "wide" | "full";

export const WIDTH_CLASSES: Record<PageWidth, string> = {
  constrained: "mx-auto w-full max-w-6xl",
  wide: "mx-auto w-full max-w-[96rem]",
  full: "",
};

// Data-dense screens that always render at full width regardless of the
// Appearance "page width" setting.
export const FULL_WIDTH_ROUTES = ["/dashboard", "/analytics"];

// The admin workspace is always full width; the Appearance page-width setting
// applies to the main staff workspace only.
export const ADMIN_ROUTES = ["/admin"];

// Routes with their own layout width lock. The learner portal layout caps its
// content at max-w-6xl, so it stays constrained regardless of the setting.
// The member portal and learner account shells likewise use their own fixed
// widths (max-w-5xl and max-w-4xl).
export const CONSTRAINED_ROUTES = ["/learn"];

// Routes that are at least wide when the global setting is Constrained.
// Prefix matching means a listed parent widens its descendants too.
export const WIDE_ROUTES = [
  "/students",
  "/classes",
  "/attendance",
  "/belts",
  "/memberships",
  "/trials",
  "/trainers",
  "/incidents",
  "/compliance",
  "/reports",
];

export function parsePageWidth(value: string | null | undefined): PageWidth {
  return value === "constrained" || value === "wide" || value === "full"
    ? value
    : "constrained";
}

function matches(route: string, pathname: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function resolvePageWidth(
  pageWidth: PageWidth,
  pathname: string,
): PageWidth {
  if (FULL_WIDTH_ROUTES.some((route) => matches(route, pathname))) {
    return "full";
  }
  if (ADMIN_ROUTES.some((route) => matches(route, pathname))) {
    return "full";
  }
  if (CONSTRAINED_ROUTES.some((route) => matches(route, pathname))) {
    return "constrained";
  }
  if (WIDE_ROUTES.some((route) => matches(route, pathname))) {
    return pageWidth === "constrained" ? "wide" : pageWidth;
  }
  return pageWidth;
}

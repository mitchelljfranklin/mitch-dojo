import Link from "next/link";
import { Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { LearningMenuNode } from "@/lib/db/learning";

async function MenuNode({ node }: { node: LearningMenuNode }) {
  const translate = await getTranslations("LearningUI.nav");
  const href =
    node.kind === "SCHEDULE"
      ? "/learn/schedule"
      : node.slug
        ? `/learn/${node.slug}`
        : "/learn";

  if (node.kind === "GROUP") {
    if (node.state === "LOCKED") {
      return (
        <li>
          <span className="text-muted-foreground flex items-center gap-1.5 px-2 py-1 text-sm">
            <Lock className="size-3.5" aria-hidden />
            {node.label}
          </span>
        </li>
      );
    }
    return (
      <li>
        <details className="group">
          <summary className="hover:bg-muted cursor-pointer list-none rounded-md px-2 py-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
            {node.label}
          </summary>
          <ul className="mt-1 flex flex-col gap-0.5 border-l pl-2">
            {node.children.map((child) => (
              <MenuNode key={child.id} node={child} />
            ))}
          </ul>
        </details>
      </li>
    );
  }

  if (node.state === "LOCKED") {
    return (
      <li>
        <span
          className="text-muted-foreground flex items-center gap-1.5 rounded-md px-2 py-1 text-sm"
          title={
            node.required
              ? translate("lockedAt", {
                  belt: node.required.beltName,
                  discipline: node.required.disciplineName,
                })
              : translate("locked")
          }
        >
          <Lock className="size-3.5" aria-hidden />
          {node.label}
        </span>
      </li>
    );
  }

  return (
    <li>
      <Link
        href={href}
        className="hover:bg-muted block rounded-md px-2 py-1 text-sm"
      >
        {node.label}
      </Link>
      {node.children.length > 0 ? (
        <ul className="mt-0.5 flex flex-col gap-0.5 border-l pl-2">
          {node.children.map((child) => (
            <MenuNode key={child.id} node={child} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export async function LearningNav({ nodes }: { nodes: LearningMenuNode[] }) {
  const translate = await getTranslations("LearningUI.nav");
  return (
    <nav aria-label={translate("menu")} className="flex flex-col gap-1">
      <Link
        href="/learn"
        className="hover:bg-muted rounded-md px-2 py-1 text-sm font-semibold"
      >
        {translate("home")}
      </Link>
      {nodes.length === 0 ? (
        <p className="text-muted-foreground px-2 py-1 text-xs">
          {translate("empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {nodes.map((node) => (
            <MenuNode key={node.id} node={node} />
          ))}
        </ul>
      )}
    </nav>
  );
}

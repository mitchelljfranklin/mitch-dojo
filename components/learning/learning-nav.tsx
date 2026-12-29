import { Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { LearningMenuGroup } from "@/components/learning/learning-menu-group";
import { LearningNavLink } from "@/components/learning/learning-nav-link";
import { LearningSearchForm } from "@/components/learning/learning-search-form";
import type { LearningMenuNode } from "@/lib/db/learning";

async function MenuNode({
  node,
  preview,
}: {
  node: LearningMenuNode;
  preview: boolean;
}) {
  const translate = await getTranslations("LearningUI.nav");
  const href =
    node.kind === "SCHEDULE"
      ? "/learn/schedule"
      : node.slug
        ? `/learn/${node.slug}`
        : "/learn";

  if (node.kind === "GROUP") {
    if (node.state === "LOCKED") {
      const lockedText = node.required
        ? translate("lockedAt", {
            belt: node.required.beltName,
            discipline: node.required.disciplineName,
          })
        : translate("locked");
      return (
        <li>
          <span className="text-muted-foreground flex items-start gap-1.5 px-2 py-1 text-sm">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span className="flex min-w-0 flex-col">
              <span dir="auto">{node.label}</span>
              <span className="text-xs leading-tight">{lockedText}</span>
            </span>
          </span>
        </li>
      );
    }
    return (
      <li>
        <LearningMenuGroup label={node.label}>
          {node.children.map((child) => (
            <MenuNode key={child.id} node={child} preview={preview} />
          ))}
        </LearningMenuGroup>
      </li>
    );
  }

  if (node.state === "LOCKED") {
    const lockedText = node.required
      ? translate("lockedAt", {
          belt: node.required.beltName,
          discipline: node.required.disciplineName,
        })
      : translate("locked");
    return (
      <li>
        <span className="text-muted-foreground flex items-start gap-1.5 rounded-md px-2 py-1 text-sm">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="flex min-w-0 flex-col">
            <span dir="auto">{node.label}</span>
            <span className="text-xs leading-tight">{lockedText}</span>
          </span>
        </span>
      </li>
    );
  }

  return (
    <li>
      <LearningNavLink href={href} preview={preview}>
        <span dir="auto">{node.label}</span>
      </LearningNavLink>
      {node.children.length > 0 ? (
        <ul className="mt-0.5 flex flex-col gap-0.5 border-s ps-2">
          {node.children.map((child) => (
            <MenuNode key={child.id} node={child} preview={preview} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export async function LearningNav({
  nodes,
  preview = false,
}: {
  nodes: LearningMenuNode[];
  preview?: boolean;
}) {
  const translate = await getTranslations("LearningUI.nav");
  return (
    <nav aria-label={translate("menu")} className="flex flex-col gap-1">
      {!preview ? <LearningSearchForm /> : null}
      <LearningNavLink
        href="/learn"
        className="font-semibold"
        preview={preview}
      >
        {translate("home")}
      </LearningNavLink>
      {nodes.length === 0 ? (
        <p className="text-muted-foreground px-2 py-1 text-xs">
          {translate("empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {nodes.map((node) => (
            <MenuNode key={node.id} node={node} preview={preview} />
          ))}
        </ul>
      )}
    </nav>
  );
}

import type { ReactNode } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BookOpen, ExternalLink, LogOut, UserRound } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Button } from "@/components/ui/button";
import { isLearningEnabled } from "@/lib/settings";

export type LearnerHeaderSection = "learning" | "portal" | "account";

type LearnerHeaderProps = {
  active: LearnerHeaderSection;
  signOutAction: (formData: FormData) => void | Promise<void>;
  showAccount?: boolean;
  showSignOut?: boolean;
  leading?: ReactNode;
  childSwitcher?: ReactNode;
};

export async function LearnerHeader({
  active,
  signOutAction,
  showAccount = true,
  showSignOut = true,
  leading,
  childSwitcher,
}: LearnerHeaderProps) {
  const translatePortal = await getTranslations("Portal");
  const translateAccount = await getTranslations("Learner.account");
  const translateCommon = await getTranslations("Common");
  const learningEnabled = await isLearningEnabled();

  const navItems = [
    ...(learningEnabled
      ? [
          {
            key: "learning" as const,
            href: "/learn",
            label: translatePortal("openLearning"),
            icon: BookOpen,
          },
        ]
      : []),
    {
      key: "portal" as const,
      href: "/portal",
      label: translatePortal("label"),
      icon: ExternalLink,
    },
    {
      key: "account" as const,
      href: "/learn/account",
      label: translateAccount("title"),
      icon: UserRound,
    },
  ].filter((item) => item.key !== "account" || showAccount);

  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 p-4">
        <Link
          href={learningEnabled ? "/learn" : "/portal"}
          className="focus-visible:ring-ring/50 shrink-0 rounded-sm outline-none focus-visible:ring-2"
        >
          <BrandMark />
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {leading}
          {childSwitcher}
          <LocaleSwitcher />
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            return (
              <Button
                key={item.key}
                asChild
                size="sm"
                variant={isActive ? "secondary" : "outline"}
              >
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {item.label}
                </Link>
              </Button>
            );
          })}
          {showSignOut ? (
            <form action={signOutAction}>
              <Button type="submit" size="sm" variant="outline">
                <LogOut className="size-4" aria-hidden="true" />
                {translateCommon("signOut")}
              </Button>
            </form>
          ) : null}
        </div>
      </div>
    </header>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// Mobile drawer for the learner menu. The server-rendered navigation is passed
// in as children so the access-filtered tree is not rebuilt on the client.
export function LearningMobileNav({ children }: { children: ReactNode }) {
  const translate = useTranslations("LearningUI.nav");
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline">
          <Menu className="size-4" aria-hidden />
          {translate("openMenu")}
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-80 overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{translate("menu")}</SheetTitle>
          <SheetDescription>{translate("menuHint")}</SheetDescription>
        </SheetHeader>
        <div
          className="mt-4"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
          onSubmit={(event) => {
            if ((event.target as HTMLElement).closest("form")) setOpen(false);
          }}
        >
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}

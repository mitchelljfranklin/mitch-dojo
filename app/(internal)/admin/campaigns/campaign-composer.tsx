"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/section-card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  createCampaignAction,
  type CampaignActionState,
} from "@/lib/actions/campaigns";

type Option = { id: string; name: string };

type CampaignComposerProps = {
  locations: Option[];
  disciplines: Option[];
  courses: Option[];
};

const AUDIENCE_VALUES = [
  "ALL",
  "LOCATION",
  "DISCIPLINE",
  "COURSE",
  "OVERDUE",
] as const;

export function CampaignComposer({
  locations,
  disciplines,
  courses,
}: CampaignComposerProps) {
  const translate = useTranslations("Admin.campaigns");
  const [state, formAction, isPending] = useActionState<
    CampaignActionState,
    FormData
  >(createCampaignAction, undefined);
  useActionFeedback(state);

  const [audience, setAudience] = useState("ALL");
  const refOptions =
    audience === "LOCATION"
      ? locations
      : audience === "DISCIPLINE"
        ? disciplines
        : audience === "COURSE"
          ? courses
          : [];
  const needsRef = refOptions.length > 0;

  return (
    <SectionCard title={translate("composerTitle")}>
      <form action={formAction} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="audienceType" value={audience} />
        <FormField label={translate("subject")} htmlFor="campaign-subject">
          <Input
            id="campaign-subject"
            name="subject"
            required
            maxLength={150}
            placeholder={translate("subjectPlaceholder")}
          />
        </FormField>
        <FormField label={translate("audience")} htmlFor="campaign-audience">
          {(controlProps) => (
            <Select value={audience} onValueChange={setAudience}>
              <SelectTrigger {...controlProps} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIENCE_VALUES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {translate(`audiences.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        {needsRef ? (
          <FormField label={translate("target")} htmlFor="campaign-ref">
            <select
              id="campaign-ref"
              name="audienceRefId"
              required
              defaultValue=""
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm shadow-xs"
            >
              <option value="" disabled>
                {translate("choose")}
              </option>
              {refOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}
        <div className="min-w-0 sm:col-span-2">
          <FormField
            label={translate("message")}
            htmlFor="campaign-body"
            helpText={translate("messageHint")}
          >
            <Textarea
              id="campaign-body"
              name="body"
              rows={6}
              required
              maxLength={5000}
              placeholder={translate("messagePlaceholder")}
            />
          </FormField>
        </div>
        {state && "error" in state ? (
          <p
            className="text-destructive-text text-sm sm:col-span-2"
            role="alert"
          >
            {state.error}
          </p>
        ) : null}
        {state && "ok" in state && state.ok ? (
          <p className="text-success-text text-sm sm:col-span-2" role="status">
            {state.message}
          </p>
        ) : null}
        <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4 sm:col-span-2">
          <Button type="submit" disabled={isPending}>
            <Send aria-hidden="true" className="size-4" />
            {isPending ? translate("queueing") : translate("queue")}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}

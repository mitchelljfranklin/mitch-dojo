"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/section-card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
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
      <form action={formAction} className="flex max-w-2xl flex-col gap-4">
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
              <SelectTrigger {...controlProps}>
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
          <div className="grid gap-2">
            <Label htmlFor="campaign-ref">{translate("target")}</Label>
            <select
              id="campaign-ref"
              name="audienceRefId"
              required
              defaultValue=""
              className="border-input bg-background h-9 rounded-md border px-3 text-sm"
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
          </div>
        ) : null}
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
        {state && "error" in state ? (
          <p className="text-destructive-text text-sm" role="alert">
            {state.error}
          </p>
        ) : null}
        {state && "ok" in state && state.ok ? (
          <p className="text-success-text text-sm" role="status">
            {state.message}
          </p>
        ) : null}
        <div>
          <Button type="submit" disabled={isPending}>
            {isPending ? translate("queueing") : translate("queue")}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}

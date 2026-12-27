"use client";

import { useState } from "react";

import { PaymentMethodField } from "@/components/payment-method-field";
import { RecipientListField } from "@/components/recipient-list-field";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SectionCard } from "@/components/section-card";

const DISCIPLINE_OPTIONS = [
  { id: "karate", label: "Karate" },
  { id: "judo", label: "Judo" },
  { id: "bjj", label: "Brazilian Jiu-Jitsu" },
  { id: "tkd", label: "Taekwondo" },
];

const PAYMENT_METHODS = ["CASH", "TRANSFER", "TERMINAL", "OTHER"] as const;

type SamplePaymentMethod = (typeof PAYMENT_METHODS)[number];

const PAYMENT_METHOD_LABELS: Record<SamplePaymentMethod, string> = {
  CASH: "Cash",
  TRANSFER: "Bank transfer",
  TERMINAL: "Card terminal",
  OTHER: "Other",
};

export function StyleGuideFormSamples() {
  const [paymentMethod, setPaymentMethod] =
    useState<SamplePaymentMethod>("CASH");
  const [recipients, setRecipients] = useState(
    "alerts@example.com, not-an-email",
  );

  return (
    <SectionCard
      title="Form controls"
      description="Labels stay visible. Errors use the destructive token and a role alert. Selects and comboboxes keep their accessible labels."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Student name" htmlFor="sg-name">
          <Input id="sg-name" placeholder="Ada Lovelace" />
        </FormField>
        <FormField label="Plan" htmlFor="sg-plan">
          {(controlProps) => (
            <Select defaultValue="adult">
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="adult">Adult monthly</SelectItem>
                <SelectItem value="kids">Kids monthly</SelectItem>
                <SelectItem value="dropin">Drop-in pass</SelectItem>
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField label="Discipline" htmlFor="sg-discipline">
          {(controlProps) => (
            <Combobox
              id={controlProps.id}
              name="sg-discipline"
              options={DISCIPLINE_OPTIONS}
              placeholder="Search disciplines…"
              emptyText="No disciplines found."
              aria-describedby={controlProps["aria-describedby"]}
              aria-invalid={Boolean(controlProps["aria-invalid"])}
            />
          )}
        </FormField>
        <FormField
          label="Email"
          htmlFor="sg-email"
          helpText="Used for class reminders and portal invites."
          error="Enter a valid email address."
        >
          <Input id="sg-email" type="email" defaultValue="not-an-email" />
        </FormField>
        <div className="flex items-center gap-2">
          <Checkbox id="sg-active-only" defaultChecked />
          <Label htmlFor="sg-active-only">Active students only</Label>
        </div>
        <PaymentMethodField
          name="sg-payment-method"
          legend="Payment method"
          value={paymentMethod}
          options={PAYMENT_METHODS}
          labels={PAYMENT_METHOD_LABELS}
          onChange={setPaymentMethod}
        />
        <RecipientListField
          label="Staff alert recipients"
          htmlFor="sg-recipients"
          name="sg-recipients"
          value={recipients}
          onChange={setRecipients}
          helpText="Comma-separated addresses; valid and invalid addresses appear as chips."
        />
        <div className="grid gap-2">
          <span className="text-sm font-medium">Scope</span>
          <RadioGroup
            defaultValue="all"
            className="flex flex-wrap gap-4"
            aria-label="Scope"
          >
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="all" id="sg-scope-all" />
              All
            </label>
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="active" id="sg-scope-active" />
              Active
            </label>
            <label className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="trial" id="sg-scope-trial" />
              Trial
            </label>
          </RadioGroup>
        </div>
      </div>
    </SectionCard>
  );
}

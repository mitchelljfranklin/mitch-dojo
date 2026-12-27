"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  getInvalidRecipients,
  parseRecipients,
} from "@/lib/settings/recipients";

type RecipientListFieldProps = {
  label: string;
  htmlFor: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  helpText?: string;
  placeholder?: string;
};

export function RecipientListField({
  label,
  htmlFor,
  name,
  value,
  onChange,
  helpText,
  placeholder,
}: RecipientListFieldProps) {
  const translate = useTranslations("Admin.communications.form");
  const recipients = parseRecipients(value);
  const invalidRecipients = getInvalidRecipients(value);

  return (
    <FormField
      label={label}
      htmlFor={htmlFor}
      helpText={helpText}
      error={
        invalidRecipients.length > 0
          ? translate("recipientInvalid", {
              addresses: invalidRecipients.join(", "),
            })
          : undefined
      }
    >
      {(controlProps) => (
        <div className="flex flex-col">
          <Input
            {...controlProps}
            name={name}
            type="text"
            inputMode="email"
            placeholder={placeholder}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          {recipients.length > 0 ? (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {recipients.map((address, index) =>
                invalidRecipients.includes(address) ? (
                  <Badge
                    key={`${address}-${index}`}
                    className="bg-destructive/10 text-destructive-text"
                  >
                    {address}
                  </Badge>
                ) : (
                  <Badge key={`${address}-${index}`} variant="secondary">
                    {address}
                  </Badge>
                ),
              )}
            </div>
          ) : null}
        </div>
      )}
    </FormField>
  );
}

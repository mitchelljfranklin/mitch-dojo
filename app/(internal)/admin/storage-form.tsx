"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Cloud,
  CheckCircle2,
  HardDrive,
  Save,
  Send,
  ShieldCheck,
} from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { cn } from "@/lib/utils";
import { saveStorageSettings, testStorageConnectionAction } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import type { StorageSettingsView } from "@/lib/settings";

type StorageFormProps = {
  defaults: StorageSettingsView;
};

type Provider = "local" | "s3" | "azure";

const initialState: { ok: boolean; message: string } | undefined = undefined;

export function StorageForm(props: StorageFormProps) {
  const fingerprint = JSON.stringify(props.defaults);
  return <StorageFormInner key={fingerprint} {...props} />;
}

function SecretStatus({ configured }: { configured: boolean }) {
  const translate = useTranslations("Admin.storage.form");
  return (
    <Badge
      className={
        configured
          ? "bg-success/10 text-success-text"
          : "bg-muted text-muted-foreground"
      }
    >
      {configured ? translate("configured") : translate("notSet")}
    </Badge>
  );
}

function StorageFormInner({ defaults }: StorageFormProps) {
  const translate = useTranslations("Admin.storage.form");
  const [state, formAction, isPending] = useActionState(
    saveStorageSettings,
    initialState,
  );
  useActionFeedback(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  const [testState, testAction, isTesting] = useActionState(
    testStorageConnectionAction,
    initialState,
  );
  useActionFeedback(testState);

  const [provider, setProvider] = useState<Provider>(defaults.provider);

  const providerOptions: {
    value: Provider;
    title: string;
    description: string;
    security: string;
  }[] = [
    {
      value: "local",
      title: translate("localDisk"),
      description: translate("providerLocalDesc"),
      security: translate("providerLocalSecurity"),
    },
    {
      value: "s3",
      title: translate("s3"),
      description: translate("providerS3Desc"),
      security: translate("providerS3Security"),
    },
    {
      value: "azure",
      title: translate("azure"),
      description: translate("providerAzureDesc"),
      security: translate("providerAzureSecurity"),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <ActionForm
        ref={formRef}
        action={formAction}
        className="flex flex-col gap-6"
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">
            {translate("providerLegend")}
          </legend>
          <div className="grid gap-3 md:grid-cols-3">
            {providerOptions.map((option) => {
              const selected = provider === option.value;
              const Icon = option.value === "local" ? HardDrive : Cloud;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "flex cursor-pointer flex-col gap-2 rounded-xl border p-4 transition-colors",
                    selected
                      ? "border-primary bg-primary/5"
                      : "border-border/60 hover:bg-muted/40",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <input
                        type="radio"
                        name="provider"
                        value={option.value}
                        checked={selected}
                        onChange={() => setProvider(option.value)}
                        className="accent-primary size-4"
                      />
                      <Icon className="size-4" aria-hidden="true" />
                      {option.title}
                    </span>
                    {selected ? (
                      <CheckCircle2
                        className="text-primary-text size-4"
                        aria-hidden="true"
                      />
                    ) : null}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {option.description}
                  </span>
                  <span className="text-muted-foreground flex items-start gap-1.5 text-xs">
                    <ShieldCheck
                      className="mt-0.5 size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    {option.security}
                  </span>
                </label>
              );
            })}
          </div>
          <p className="text-muted-foreground text-xs">
            {translate("providerHint")}
          </p>
        </fieldset>

        <InfoCallout tone="warning" title={translate("migrationTitle")}>
          {translate("migrationNote")}
        </InfoCallout>

        {provider === "local" ? (
          <p className="text-muted-foreground border-border/60 border-t pt-6 text-sm">
            {translate("localDisk")} — {translate("providerLocalSecurity")}
          </p>
        ) : null}

        {provider === "s3" ? (
          <div className="border-border/60 flex min-w-0 flex-col gap-4 border-t pt-6">
            <h3 className="text-sm font-semibold">{translate("s3Heading")}</h3>
            <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
              <FormField label={translate("bucket")} htmlFor="s3-bucket">
                <Input
                  id="s3-bucket"
                  name="s3Bucket"
                  defaultValue={defaults.s3Bucket}
                />
              </FormField>
              <FormField label={translate("region")} htmlFor="s3-region">
                <Input
                  id="s3-region"
                  name="s3Region"
                  defaultValue={defaults.s3Region}
                  placeholder={translate("regionPlaceholder")}
                />
              </FormField>
              <FormField
                label={translate("accessKeyId")}
                htmlFor="s3-accessKeyId"
              >
                <Input
                  id="s3-accessKeyId"
                  name="s3AccessKeyId"
                  defaultValue={defaults.s3AccessKeyId}
                />
              </FormField>
              <FormField
                label={
                  <span className="flex flex-wrap items-center gap-2">
                    {translate("secretKey")}
                    <SecretStatus configured={defaults.s3SecretConfigured} />
                  </span>
                }
                htmlFor="s3-secretAccessKey"
                helpText={translate("secretHint")}
              >
                <Input
                  id="s3-secretAccessKey"
                  name="s3SecretAccessKey"
                  type="password"
                  defaultValue=""
                  autoComplete="off"
                  placeholder={defaults.s3SecretConfigured ? "••••••••" : ""}
                />
              </FormField>
            </div>
          </div>
        ) : null}

        {provider === "azure" ? (
          <div className="border-border/60 flex min-w-0 flex-col gap-4 border-t pt-6">
            <h3 className="text-sm font-semibold">
              {translate("azureHeading")}
            </h3>
            <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
              <FormField
                label={translate("containerName")}
                htmlFor="azure-containerName"
              >
                <Input
                  id="azure-containerName"
                  name="azureContainerName"
                  defaultValue={defaults.azureContainerName}
                />
              </FormField>
              <FormField
                label={
                  <span className="flex flex-wrap items-center gap-2">
                    {translate("connectionString")}
                    <SecretStatus
                      configured={defaults.azureConnectionStringConfigured}
                    />
                  </span>
                }
                htmlFor="azure-connectionString"
                helpText={translate("secretHint")}
              >
                <Input
                  id="azure-connectionString"
                  name="azureConnectionString"
                  type="password"
                  defaultValue=""
                  autoComplete="off"
                  placeholder={
                    defaults.azureConnectionStringConfigured ? "••••••••" : ""
                  }
                />
              </FormField>
            </div>
          </div>
        ) : null}

        {provider !== "s3" ? (
          <>
            <input type="hidden" name="s3Bucket" value={defaults.s3Bucket} />
            <input type="hidden" name="s3Region" value={defaults.s3Region} />
            <input
              type="hidden"
              name="s3AccessKeyId"
              value={defaults.s3AccessKeyId}
            />
          </>
        ) : null}
        {provider !== "azure" ? (
          <input
            type="hidden"
            name="azureContainerName"
            value={defaults.azureContainerName}
          />
        ) : null}

        {state && !state.ok ? (
          <p className="text-destructive-text text-sm" role="alert">
            {state.message}
          </p>
        ) : null}
        {state && state.ok ? (
          <p className="text-success-text text-sm" role="status">
            {state.message}
          </p>
        ) : null}
        <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending}
            className="w-fit"
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("saving") : translate("save")}
          </SubmitButton>
        </div>
      </ActionForm>

      <ActionForm
        action={testAction}
        className="border-border/60 flex flex-col gap-3 border-t pt-6"
      >
        <div>
          <h3 className="text-sm font-semibold">{translate("testTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("testHint")}
          </p>
        </div>
        <SubmitButton
          type="submit"
          variant="outline"
          pending={isTesting}
          disabled={isTesting}
          className="w-fit"
          icon={<Send aria-hidden="true" className="size-4" />}
        >
          {isTesting ? translate("testing") : translate("test")}
        </SubmitButton>
        {testState && !testState.ok ? (
          <p className="text-destructive-text text-sm" role="alert">
            {testState.message}
          </p>
        ) : null}
        {testState && testState.ok ? (
          <p className="text-success-text text-sm" role="status">
            {testState.message}
          </p>
        ) : null}
      </ActionForm>
    </div>
  );
}

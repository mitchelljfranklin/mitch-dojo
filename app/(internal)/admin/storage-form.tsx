"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveStorageSettings, testStorageConnectionAction } from "./actions";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import type { StorageSettingsView } from "@/lib/settings";

type StorageFormProps = {
  defaults: StorageSettingsView;
};

const initialState: { ok: boolean; message: string } | undefined = undefined;

export function StorageForm(props: StorageFormProps) {
  const fingerprint = JSON.stringify(props.defaults);
  return <StorageFormInner key={fingerprint} {...props} />;
}

function StorageFormInner({ defaults }: StorageFormProps) {
  const translate = useTranslations("Admin.storage.form");
  const [state, formAction, isPending] = useActionState(
    saveStorageSettings,
    initialState,
  );
  useActionFeedback(state);

  const [testState, testAction, isTesting] = useActionState(
    testStorageConnectionAction,
    initialState,
  );
  useActionFeedback(testState);

  return (
    <div className="flex flex-col gap-6">
      <form action={formAction} className="flex flex-col gap-6">
        <div className="max-w-md">
          <FormField
            label={translate("provider")}
            htmlFor="storage-provider"
            helpText={translate("providerHint")}
          >
            {(controlProps) => (
              <Select
                key={defaults.provider}
                name="provider"
                defaultValue={defaults.provider}
              >
                <SelectTrigger {...controlProps} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">
                    {translate("localDisk")}
                  </SelectItem>
                  <SelectItem value="s3">{translate("s3")}</SelectItem>
                  <SelectItem value="azure">{translate("azure")}</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>
        </div>

        <div className="border-border/60 grid gap-6 border-t pt-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <h3 className="text-sm font-semibold">{translate("s3Heading")}</h3>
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
              label={translate("secretKey")}
              htmlFor="s3-secretAccessKey"
              helpText={translate("secretHint")}
            >
              <Input
                id="s3-secretAccessKey"
                name="s3SecretAccessKey"
                type="password"
                defaultValue=""
                placeholder={defaults.s3SecretConfigured ? "········" : ""}
              />
            </FormField>
          </div>

          <div className="lg:border-border/60 flex min-w-0 flex-col gap-4 lg:border-s lg:ps-6">
            <h3 className="text-sm font-semibold">
              {translate("azureHeading")}
            </h3>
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
              label={translate("connectionString")}
              htmlFor="azure-connectionString"
              helpText={translate("secretHint")}
            >
              <Input
                id="azure-connectionString"
                name="azureConnectionString"
                type="password"
                defaultValue=""
                placeholder={
                  defaults.azureConnectionStringConfigured ? "········" : ""
                }
              />
            </FormField>
          </div>
        </div>

        <div className="border-border/60 flex items-center justify-end gap-2 border-t pt-4">
          <Button type="submit" disabled={isPending} className="w-fit">
            <Save aria-hidden="true" className="size-4" />
            {isPending ? translate("saving") : translate("save")}
          </Button>
        </div>
      </form>

      <form
        action={testAction}
        className="border-border/60 flex flex-col gap-3 border-t pt-6"
      >
        <div>
          <h3 className="text-sm font-semibold">{translate("testTitle")}</h3>
          <p className="text-muted-foreground text-xs">
            {translate("testHint")}
          </p>
        </div>
        <Button
          type="submit"
          variant="outline"
          disabled={isTesting}
          className="w-fit"
        >
          <Send aria-hidden="true" className="size-4" />
          {isTesting ? translate("testing") : translate("test")}
        </Button>
      </form>
    </div>
  );
}

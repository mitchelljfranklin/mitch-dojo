"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { SectionCard } from "@/components/section-card";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  createTrainerAction,
  deleteTrainerAction,
  updateTrainerAction,
  type TrainerActionState,
} from "@/lib/actions/trainers";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";
import { TrainerVerifications } from "./trainer-verifications";

export type TrainerView = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  bio: string | null;
  isActive: boolean;
  userId: string | null;
  userName: string | null;
  courseCount: number;
  verifications: { expired: number; expiring: number; missing: number };
};

export type LinkableUser = {
  id: string;
  name: string;
  email: string;
  linkedTrainerId: string | null;
};

type EditorTarget = TrainerView | "new";

const initialState: TrainerActionState = undefined;

function TrainerFields({
  trainer,
  linkableUsers,
  linkableUsersLoading,
  linkableUsersError,
  onRetryLinkableUsers,
}: {
  trainer?: TrainerView;
  linkableUsers: LinkableUser[];
  linkableUsersLoading: boolean;
  linkableUsersError: boolean;
  onRetryLinkableUsers: () => void;
}) {
  const translate = useTranslations("Trainers.form");
  // Include unlinked users, plus the account already linked to this trainer
  // (so editing shows it rather than blanking it).
  const userOptions = linkableUsers.filter(
    (user) =>
      user.linkedTrainerId === null || user.linkedTrainerId === trainer?.id,
  );
  const linkedUserMissing =
    Boolean(trainer?.userId) &&
    !userOptions.some((user) => user.id === trainer?.userId);

  return (
    <>
      <FormField label={translate("name")} htmlFor="trainer-name">
        <Input
          id="trainer-name"
          name="name"
          dir="auto"
          defaultValue={trainer?.name}
          required
          maxLength={80}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("email")} htmlFor="trainer-email">
          <Input
            id="trainer-email"
            name="email"
            dir="auto"
            type="email"
            defaultValue={trainer?.email ?? ""}
          />
        </FormField>
        <FormField label={translate("phone")} htmlFor="trainer-phone">
          <Input
            id="trainer-phone"
            name="phone"
            defaultValue={trainer?.phone ?? ""}
          />
        </FormField>
      </div>
      <FormField label={translate("bio")} htmlFor="trainer-bio">
        <Textarea
          id="trainer-bio"
          name="bio"
          dir="auto"
          rows={3}
          defaultValue={trainer?.bio ?? ""}
        />
      </FormField>
      <FormField
        label={
          <>
            {translate("linkedAccount")}{" "}
            <span className="text-muted-foreground font-normal">
              {translate("optional")}
            </span>
          </>
        }
        htmlFor="trainer-user"
        helpText={translate("linkHint")}
      >
        {(controlProps) => (
          <div className="grid gap-2">
            <Select
              name="userId"
              defaultValue={trainer?.userId ?? ""}
              disabled={linkableUsersLoading}
            >
              <SelectTrigger {...controlProps}>
                <SelectValue placeholder={translate("noAccount")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{translate("noAccount")}</SelectItem>
                {linkedUserMissing && trainer?.userId ? (
                  <SelectItem value={trainer.userId}>
                    {trainer.userName ??
                      trainer.email ??
                      translate("linkedAccount")}
                  </SelectItem>
                ) : null}
                {userOptions.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.name} ({user.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {linkableUsersLoading ? (
              <p
                className="text-muted-foreground flex items-center gap-1.5 text-xs"
                role="status"
              >
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                {translate("loadingAccounts")}
              </p>
            ) : null}
            {linkableUsersError ? (
              <div
                className="text-destructive-text flex flex-wrap items-center gap-2 text-xs"
                role="alert"
              >
                <span>{translate("accountsError")}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onRetryLinkableUsers}
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  {translate("retry")}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </FormField>
      <label className="flex w-fit items-center gap-2 text-sm">
        <Checkbox
          name="isActive"
          defaultChecked={trainer ? trainer.isActive : true}
        />
        {translate("active")}
      </label>
    </>
  );
}

function NewTrainerForm({
  linkableUsers,
  linkableUsersLoading,
  linkableUsersError,
  onRetryLinkableUsers,
  onClose,
}: {
  linkableUsers: LinkableUser[];
  linkableUsersLoading: boolean;
  linkableUsersError: boolean;
  onRetryLinkableUsers: () => void;
  onClose: () => void;
}) {
  const translate = useTranslations("Trainers.form");
  const [state, formAction, isPending] = useActionState(
    createTrainerAction,
    initialState,
  );
  useActionFeedback(state);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onClose();
    }
  }, [state, onClose]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <TrainerFields
        linkableUsers={linkableUsers}
        linkableUsersLoading={linkableUsersLoading}
        linkableUsersError={linkableUsersError}
        onRetryLinkableUsers={onRetryLinkableUsers}
      />
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending || linkableUsersLoading}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("creating") : translate("create")}
        </SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

function EditTrainerForm({
  trainer,
  linkableUsers,
  linkableUsersLoading,
  linkableUsersError,
  onRetryLinkableUsers,
  onClose,
}: {
  trainer: TrainerView;
  linkableUsers: LinkableUser[];
  linkableUsersLoading: boolean;
  linkableUsersError: boolean;
  onRetryLinkableUsers: () => void;
  onClose: () => void;
}) {
  const translate = useTranslations("Trainers.form");
  const [state, formAction, isPending] = useActionState(
    updateTrainerAction,
    initialState,
  );
  useActionFeedback(state);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onClose();
    }
  }, [state, onClose]);

  return (
    <div className="flex flex-1 flex-col gap-6 px-4">
      <ActionForm
        id={`edit-trainer-${trainer.id}`}
        action={formAction}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="trainerId" value={trainer.id} />
        <TrainerFields
          trainer={trainer}
          linkableUsers={linkableUsers}
          linkableUsersLoading={linkableUsersLoading}
          linkableUsersError={linkableUsersError}
          onRetryLinkableUsers={onRetryLinkableUsers}
        />
      </ActionForm>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="grid gap-3 border-t pt-4">
        <Label>{translate("verifications")}</Label>
        <TrainerVerifications trainerId={trainer.id} />
      </div>

      <div className="mt-auto grid gap-2 border-t pt-4">
        <Label>{translate("danger")}</Label>
        <form id={`delete-trainer-${trainer.id}`} action={deleteTrainerAction}>
          <input type="hidden" name="trainerId" value={trainer.id} />
          <ConfirmDialog
            title={translate("delete")}
            description={translate("deleteHint")}
            confirmLabel={translate("delete")}
            formId={`delete-trainer-${trainer.id}`}
          >
            <Button type="button" size="sm" variant="destructive">
              <Trash2 aria-hidden="true" className="size-4" />
              {translate("delete")}
            </Button>
          </ConfirmDialog>
        </form>
        <p className="text-muted-foreground text-xs">
          {translate("deleteHint")}
        </p>
      </div>

      <SheetFooter className="px-0">
        <SubmitButton
          type="submit"
          form={`edit-trainer-${trainer.id}`}
          pending={isPending}
          disabled={isPending || linkableUsersLoading}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </div>
  );
}

const TRAINER_FILTER_DEFAULTS: { q: string } = { q: "" };

export function TrainersManager({
  trainers,
  canEdit,
}: {
  trainers: TrainerView[];
  canEdit: boolean;
}) {
  const translate = useTranslations("Trainers.manager");
  const translateCommon = useTranslations("Common");
  const { values, setFilter, clearFilters } = useUrlFilters(
    TRAINER_FILTER_DEFAULTS,
    { debounceMs: 250 },
  );
  const query = values.q;
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const [linkableUsers, setLinkableUsers] = useState<LinkableUser[]>([]);
  const [linkableUsersStatus, setLinkableUsersStatus] = useState<
    "ready" | "loading" | "error"
  >("ready");
  const linkableRequestRef = useRef(0);
  const { rememberTrigger, restoreFocus } = useSheetTriggerFocus();
  const closeEditor = useCallback(() => {
    setEditing(null);
    restoreFocus();
  }, [restoreFocus]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return trainers;
    return trainers.filter(
      (trainer) =>
        trainer.name.toLowerCase().includes(term) ||
        (trainer.email ?? "").toLowerCase().includes(term),
    );
  }, [trainers, query]);

  const editingTrainer =
    editing && editing !== "new"
      ? (trainers.find((trainer) => trainer.id === editing.id) ?? null)
      : null;

  const isOpen = editing === "new" || editingTrainer !== null;

  useEffect(() => {
    if (editing !== null && !isOpen) {
      restoreFocus();
    }
  }, [editing, isOpen, restoreFocus]);

  const loadLinkableUsers = useCallback(async () => {
    if (!canEdit) return;
    const requestId = ++linkableRequestRef.current;
    setLinkableUsersStatus("loading");
    try {
      const response = await fetch("/api/trainers/linkable-users");
      if (!response.ok) throw new Error("Failed to load staff accounts");
      const users = (await response.json()) as LinkableUser[];
      if (requestId !== linkableRequestRef.current) return;
      setLinkableUsers(users);
      setLinkableUsersStatus("ready");
    } catch {
      if (requestId !== linkableRequestRef.current) return;
      setLinkableUsers([]);
      setLinkableUsersStatus("error");
    }
  }, [canEdit]);

  function openEditor(target: EditorTarget, trigger: HTMLButtonElement) {
    rememberTrigger(trigger);
    setEditing(target);
    void loadLinkableUsers();
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        trailing={
          canEdit && trainers.length > 0 ? (
            <Button
              size="sm"
              onClick={(event) => openEditor("new", event.currentTarget)}
            >
              <Plus aria-hidden="true" className="size-4" />
              {translate("new")}
            </Button>
          ) : undefined
        }
      >
        <FilterField
          label={translate("searchAria")}
          htmlFor="trainer-search"
          className="w-full sm:w-64"
        >
          <Input
            id="trainer-search"
            placeholder={translate("searchPlaceholder")}
            value={query}
            onChange={(event) => setFilter("q", event.target.value)}
          />
        </FilterField>
      </FilterBar>

      {filtered.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon="trainers"
            title={
              trainers.length === 0 ? translate("empty") : translate("noMatch")
            }
            description=""
            compact
            action={
              trainers.length === 0 ? (
                canEdit ? (
                  <Button
                    size="sm"
                    onClick={(event) => openEditor("new", event.currentTarget)}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    {translate("new")}
                  </Button>
                ) : undefined
              ) : (
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  <RotateCcw aria-hidden="true" className="size-4" />
                  {translateCommon("clearSearch")}
                </Button>
              )
            }
          />
        </SectionCard>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {filtered.map((trainer) => (
            <SectionCard key={trainer.id} className="h-full">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-sm font-medium" dir="auto">
                    {trainer.name}
                    {trainer.userName ? (
                      <span className="text-muted-foreground text-xs font-normal">
                        {" "}
                        · {trainer.userName}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {trainer.email || translate("noEmail")}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Badge variant="secondary" className="text-xs">
                      {translate("courseCount", {
                        count: trainer.courseCount,
                      })}
                    </Badge>
                    {trainer.verifications.expired > 0 ? (
                      <Badge
                        variant="secondary"
                        className="bg-destructive/10 text-destructive-text text-xs"
                      >
                        {translate("expired", {
                          count: trainer.verifications.expired,
                        })}
                      </Badge>
                    ) : trainer.verifications.expiring > 0 ? (
                      <Badge
                        variant="secondary"
                        className="bg-warning/10 text-warning-text text-xs"
                      >
                        {translate("expiring", {
                          count: trainer.verifications.expiring,
                        })}
                      </Badge>
                    ) : trainer.verifications.missing > 0 ? (
                      <Badge variant="outline" className="text-xs">
                        {translate("missing", {
                          count: trainer.verifications.missing,
                        })}
                      </Badge>
                    ) : null}
                    {trainer.userId ? (
                      <Badge variant="outline" className="text-xs">
                        {translate("hasAccount")}
                      </Badge>
                    ) : null}
                    {trainer.isActive ? null : (
                      <Badge
                        variant="secondary"
                        className="bg-muted text-muted-foreground text-xs"
                      >
                        {translate("inactive")}
                      </Badge>
                    )}
                  </div>
                </div>
                {canEdit ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(event) =>
                      openEditor(trainer, event.currentTarget)
                    }
                    aria-label={`${translateCommon("edit")} ${trainer.name}`}
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                    {translateCommon("edit")}
                  </Button>
                ) : null}
              </div>
            </SectionCard>
          ))}
        </div>
      )}

      {canEdit ? (
        <Sheet
          open={isOpen}
          onOpenChange={(open) => {
            if (!open) closeEditor();
          }}
        >
          {editing === "new" ? (
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
              <SheetHeader>
                <SheetTitle>{translate("addTitle")}</SheetTitle>
                <SheetDescription>
                  {translate("addDescription")}
                </SheetDescription>
              </SheetHeader>
              <NewTrainerForm
                linkableUsers={linkableUsers}
                linkableUsersLoading={linkableUsersStatus === "loading"}
                linkableUsersError={linkableUsersStatus === "error"}
                onRetryLinkableUsers={() => {
                  void loadLinkableUsers();
                }}
                onClose={closeEditor}
              />
            </SheetContent>
          ) : editingTrainer ? (
            <SheetContent
              key={editingTrainer.id}
              className="w-full overflow-y-auto sm:max-w-lg"
            >
              <SheetHeader>
                <SheetTitle>{editingTrainer.name}</SheetTitle>
                <SheetDescription>
                  {translate("taught", {
                    count: editingTrainer.courseCount,
                  })}
                </SheetDescription>
              </SheetHeader>
              <EditTrainerForm
                trainer={editingTrainer}
                linkableUsers={linkableUsers}
                linkableUsersLoading={linkableUsersStatus === "loading"}
                linkableUsersError={linkableUsersStatus === "error"}
                onRetryLinkableUsers={() => {
                  void loadLinkableUsers();
                }}
                onClose={closeEditor}
              />
            </SheetContent>
          ) : null}
        </Sheet>
      ) : null}
    </div>
  );
}

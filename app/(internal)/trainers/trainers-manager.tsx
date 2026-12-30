"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  ClipboardCheck,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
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
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";
import { TrainerVerifications } from "./trainer-verifications";
import {
  parseTrainerStatusFilter,
  parseTrainerVerificationFilter,
  type TrainerVerificationFilter,
} from "@/lib/schemas/trainer";
import {
  matchesTrainerVerificationFilter,
  summarizeVerificationReadiness,
} from "@/lib/trainer-readiness";
import { cn } from "@/lib/utils";

export type TrainerView = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  bio: string | null;
  isActive: boolean;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  courseCount: number;
  verifications: { expired: number; expiring: number; missing: number };
  verificationBadges: {
    typeId: string;
    typeName: string;
    status: "VALID" | "EXPIRING" | "EXPIRED" | "MISSING";
    required: boolean;
  }[];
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
  const accountOptionsUnavailable = linkableUsersLoading || linkableUsersError;

  return (
    <>
      <FormField label={`${translate("name")} *`} htmlFor="trainer-name">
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
            {accountOptionsUnavailable ? (
              <input
                type="hidden"
                name="userId"
                value={trainer?.userId ?? ""}
                readOnly
              />
            ) : null}
            <Select
              name={accountOptionsUnavailable ? undefined : "userId"}
              defaultValue={trainer?.userId ?? ""}
              disabled={accountOptionsUnavailable}
            >
              <SelectTrigger {...controlProps}>
                <SelectValue placeholder={translate("noAccount")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{translate("noAccount")}</SelectItem>
                {linkedUserMissing && trainer?.userId ? (
                  <SelectItem value={trainer.userId}>
                    {trainer.userName
                      ? `${trainer.userName}${trainer.userEmail ? ` (${trainer.userEmail})` : ""}`
                      : (trainer.userEmail ??
                        trainer.email ??
                        translate("linkedAccount"))}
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
  const closeSheet = useSheetPendingClose(onClose, isPending);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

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
      <SheetFooter className="bg-background sticky bottom-0 z-10 border-t px-0 pt-3">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("creating") : translate("create")}
        </SubmitButton>
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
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
  const closeSheet = useSheetPendingClose(onClose, isPending);

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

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

      <div
        id={`trainer-verifications-${trainer.id}`}
        className="grid scroll-mt-4 gap-3 border-t pt-4"
      >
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

      <SheetFooter className="bg-background sticky bottom-0 z-10 border-t px-0 pt-3">
        <SubmitButton
          type="submit"
          form={`edit-trainer-${trainer.id}`}
          pending={isPending}
          disabled={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : translate("save")}
        </SubmitButton>
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </div>
  );
}

const TRAINER_FILTER_DEFAULTS = { q: "", status: "all", verification: "all" };

const VERIFICATION_CHIP_TONES: Record<
  TrainerView["verificationBadges"][number]["status"],
  string
> = {
  VALID: "bg-success/10 text-success-text",
  EXPIRING: "bg-warning/10 text-warning-text",
  EXPIRED: "bg-destructive/10 text-destructive-text",
  MISSING: "bg-muted text-muted-foreground",
};

function normalizeTrainerFilters(
  values: typeof TRAINER_FILTER_DEFAULTS,
): typeof TRAINER_FILTER_DEFAULTS {
  return {
    ...values,
    status: parseTrainerStatusFilter(values.status),
    verification: parseTrainerVerificationFilter(values.verification),
  };
}

export function TrainersManager({
  trainers,
  canEdit,
}: {
  trainers: TrainerView[];
  canEdit: boolean;
}) {
  const translate = useTranslations("Trainers.manager");
  const translateVerifications = useTranslations("Trainers.verifications");
  const translateCommon = useTranslations("Common");
  const { values, setFilter, clearFilters } = useUrlFilters(
    TRAINER_FILTER_DEFAULTS,
    { debounceMs: 250, normalize: normalizeTrainerFilters },
  );
  const query = values.q;
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const [editorFocus, setEditorFocus] = useState<"verifications" | null>(null);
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
    return trainers.filter((trainer) => {
      if (
        term &&
        ![
          trainer.name,
          trainer.email,
          trainer.phone,
          trainer.userName,
          trainer.userEmail,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(term)
      ) {
        return false;
      }
      if (values.status === "active" && !trainer.isActive) return false;
      if (values.status === "inactive" && trainer.isActive) return false;
      if (
        !matchesTrainerVerificationFilter(
          trainer,
          values.verification as TrainerVerificationFilter,
        )
      ) {
        return false;
      }
      return true;
    });
  }, [trainers, query, values.status, values.verification]);

  const readiness = useMemo(
    () => summarizeVerificationReadiness(trainers),
    [trainers],
  );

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

  useEffect(() => {
    if (!isOpen || editorFocus !== "verifications") return;
    const frame = requestAnimationFrame(() => {
      const targetId =
        editingTrainer !== null
          ? `trainer-verifications-${editingTrainer.id}`
          : null;
      if (!targetId) return;
      document
        .getElementById(targetId)
        ?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, editorFocus, editingTrainer]);

  function openEditor(
    target: EditorTarget,
    trigger: HTMLButtonElement,
    focus: "verifications" | null = null,
  ) {
    rememberTrigger(trigger);
    setEditorFocus(focus);
    setEditing(target);
    void loadLinkableUsers();
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4",
          readiness.attention > 0
            ? "border-warning/30 bg-warning/10"
            : "border-border/60 bg-muted/30",
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <TriangleAlert
            aria-hidden="true"
            className={cn(
              "mt-0.5 size-4 shrink-0",
              readiness.attention > 0
                ? "text-warning-text"
                : "text-muted-foreground",
            )}
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {readiness.attention > 0
                ? translate("readiness.needsAttention", {
                    count: readiness.attention,
                  })
                : translate("readiness.allClear")}
            </p>
            <p className="text-muted-foreground text-xs">
              {translate("readiness.summary", {
                expired: readiness.expired,
                expiring: readiness.expiring,
                missing: readiness.missing,
              })}
            </p>
          </div>
        </div>
        {readiness.attention > 0 ? (
          <Button
            type="button"
            size="sm"
            variant={
              values.verification === "attention" ? "default" : "outline"
            }
            aria-pressed={values.verification === "attention"}
            onClick={() =>
              setFilter(
                "verification",
                values.verification === "attention" ? "all" : "attention",
              )
            }
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            {values.verification === "attention"
              ? translate("readiness.filterActive")
              : translate("readiness.filter")}
          </Button>
        ) : null}
      </div>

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
        <FilterField
          label={translate("statusFilter")}
          htmlFor="trainer-status-filter"
          className="w-full sm:w-40"
        >
          <select
            id="trainer-status-filter"
            value={values.status}
            onChange={(event) => setFilter("status", event.target.value)}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
          >
            <option value="all">{translate("statusAll")}</option>
            <option value="active">{translate("statusActive")}</option>
            <option value="inactive">{translate("statusInactive")}</option>
          </select>
        </FilterField>
        <FilterField
          label={translate("verificationFilter")}
          htmlFor="trainer-verification-filter"
          className="w-full sm:w-48"
        >
          <select
            id="trainer-verification-filter"
            value={values.verification}
            onChange={(event) => setFilter("verification", event.target.value)}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
          >
            <option value="all">{translate("verificationAll")}</option>
            <option value="attention">
              {translate("verificationAttention")}
            </option>
            <option value="expired">{translate("verificationExpired")}</option>
            <option value="expiring">
              {translate("verificationExpiring")}
            </option>
            <option value="missing">{translate("verificationMissing")}</option>
            <option value="valid">{translate("verificationValid")}</option>
          </select>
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
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium" dir="auto">
                      {trainer.name}
                    </span>
                    <span className="text-muted-foreground text-xs" dir="auto">
                      {trainer.email || translate("noEmail")}
                      {trainer.phone ? ` · ${trainer.phone}` : ""}
                    </span>
                  </div>
                  {trainer.bio ? (
                    <p
                      className="text-muted-foreground text-xs whitespace-pre-wrap"
                      dir="auto"
                    >
                      {trainer.bio}
                    </p>
                  ) : null}
                  <span className="text-muted-foreground text-xs" dir="auto">
                    {trainer.userId
                      ? translate("linkedAccountEmail", {
                          email:
                            trainer.userEmail ??
                            trainer.userName ??
                            trainer.email ??
                            "—",
                        })
                      : translate("noLinkedAccount")}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Badge variant="secondary" className="text-xs">
                      {translate("courseCount", {
                        count: trainer.courseCount,
                      })}
                    </Badge>
                    {trainer.isActive ? (
                      <Badge
                        variant="secondary"
                        className="bg-success/10 text-success-text text-xs"
                      >
                        {translate("active")}
                      </Badge>
                    ) : (
                      <Badge
                        variant="secondary"
                        className="bg-muted text-muted-foreground text-xs"
                      >
                        {translate("inactive")}
                      </Badge>
                    )}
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
                  </div>
                  {trainer.verificationBadges.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {trainer.verificationBadges.map((badge) => (
                        <Badge
                          key={badge.typeId}
                          variant="secondary"
                          className={cn(
                            "text-xs",
                            VERIFICATION_CHIP_TONES[badge.status],
                          )}
                        >
                          <span dir="auto">{badge.typeName}</span> ·{" "}
                          {translateVerifications(`status.${badge.status}`)}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={(event) =>
                        openEditor(
                          trainer,
                          event.currentTarget,
                          "verifications",
                        )
                      }
                      aria-label={`${translate("verificationsAction")} ${trainer.name}`}
                    >
                      <ClipboardCheck aria-hidden="true" className="size-4" />
                      {translate("verificationsAction")}
                    </Button>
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
                  </div>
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

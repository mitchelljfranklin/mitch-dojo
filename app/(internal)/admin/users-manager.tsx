"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import NextLink from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import {
  Ban,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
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
  addUserAction,
  changeRoleAction,
  deleteUserAction,
  resetPasswordAction,
  toggleUserAction,
  type UserActionState,
} from "@/lib/actions/users";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";
import { useUrlFilters } from "@/hooks/use-url-filters";
import {
  filterStaffAccounts,
  parseStaffStatusFilter,
  type StaffStatusFilter,
} from "@/lib/admin-users";
import { SYSTEM_ROLE_NAMES } from "@/lib/permissions";

export type UserView = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  disabled: boolean;
  createdAt: Date | string;
  hasLocalPassword: boolean;
};

export type RoleOption = {
  id: string;
  name: string;
  permissions: string[];
};

const initialState: UserActionState = undefined;

const STAFF_FILTER_DEFAULTS: { q: string; status: StaffStatusFilter } = {
  q: "",
  status: "",
};

function normalizeStaffFilters(values: { q: string; status: string }): {
  q: string;
  status: StaffStatusFilter;
} {
  return {
    q: values.q,
    status: parseStaffStatusFilter(values.status),
  };
}

type EditorTarget = UserView | "new";

function NewUserForm({
  roles,
  onClose,
}: {
  roles: RoleOption[];
  onClose: () => void;
}) {
  const translate = useTranslations("Admin.users.form");
  const translateRoles = useTranslations("Admin.roles");
  const systemRoleNames = new Set<string>(Object.values(SYSTEM_ROLE_NAMES));
  const roleLabel = (name: string) =>
    systemRoleNames.has(name) ? translateRoles(`systemRoles.${name}`) : name;
  const [state, formAction, isPending] = useActionState(
    addUserAction,
    initialState,
  );
  useActionFeedback(state);

  useEffect(() => {
    if (state?.ok) {
      onClose();
    }
  }, [state, onClose]);

  const defaultRole = roles.find((role) => role.name === "Trainer") ?? roles[0];

  return (
    <form action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <FormField label={translate("name")} htmlFor="new-name">
        <Input id="new-name" name="name" required />
      </FormField>
      <FormField label={translate("email")} htmlFor="new-email">
        <Input id="new-email" name="email" type="email" required />
      </FormField>
      <FormField label={translate("password")} htmlFor="new-password">
        <Input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
        />
      </FormField>
      <FormField label={translate("role")} htmlFor="new-role">
        {(controlProps) => (
          <Select name="roleId" defaultValue={defaultRole?.id}>
            <SelectTrigger {...controlProps} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {roleLabel(role.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <SheetFooter className="px-0">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Plus aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("creating") : translate("create")}
        </SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </form>
  );
}

function EditUserForm({
  user,
  roles,
  isSelf,
  onClose,
}: {
  user: UserView;
  roles: RoleOption[];
  isSelf: boolean;
  onClose: () => void;
}) {
  const translate = useTranslations("Admin.users.edit");
  const translateCommon = useTranslations("Common");
  const translateRoles = useTranslations("Admin.roles");
  const systemRoleNames = new Set<string>(Object.values(SYSTEM_ROLE_NAMES));
  const roleLabel = (name: string) =>
    systemRoleNames.has(name) ? translateRoles(`systemRoles.${name}`) : name;
  return (
    <div className="flex flex-1 flex-col gap-6 px-4">
      <div className="grid gap-2">
        <Label htmlFor={`role-${user.id}`}>{translate("role")}</Label>
        <form
          action={changeRoleAction}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="userId" value={user.id} />
          <Select key={user.roleId} name="roleId" defaultValue={user.roleId}>
            <SelectTrigger id={`role-${user.id}`} className="min-w-0 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {roleLabel(role.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SubmitButton
            type="submit"
            size="sm"
            variant="secondary"
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {translate("save")}
          </SubmitButton>
        </form>
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-medium">{translate("access")}</h3>
        {isSelf ? (
          <p className="text-muted-foreground text-xs">
            {translate("selfDisableHint")}
          </p>
        ) : (
          <form id={`toggle-user-${user.id}`} action={toggleUserAction}>
            <input type="hidden" name="userId" value={user.id} />
            <input
              type="hidden"
              name="disabled"
              value={user.disabled ? "false" : "true"}
            />
            {user.disabled ? (
              <SubmitButton
                type="submit"
                size="sm"
                variant="secondary"
                icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
              >
                {translate("enable")}
              </SubmitButton>
            ) : (
              <ConfirmDialog
                title={translate("disableTitle")}
                description={translate("disableDescription", {
                  name: user.name,
                })}
                confirmLabel={translate("disableSignIn")}
                formId={`toggle-user-${user.id}`}
              >
                <Button type="button" size="sm" variant="secondary">
                  <Ban aria-hidden="true" className="size-4" />
                  {translate("disableSignIn")}
                </Button>
              </ConfirmDialog>
            )}
          </form>
        )}
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-medium">{translate("signInMethod")}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={user.hasLocalPassword ? "secondary" : "outline"}>
            {user.hasLocalPassword ? translate("local") : translate("sso")}
          </Badge>
          {user.hasLocalPassword ? (
            <form
              id={`reset-password-${user.id}`}
              action={resetPasswordAction}
              className="flex w-full flex-wrap items-end gap-2"
            >
              <input type="hidden" name="userId" value={user.id} />
              <div className="grid w-full max-w-xs gap-1.5">
                <Label
                  htmlFor={`password-${user.id}`}
                  className="text-muted-foreground text-xs font-medium"
                >
                  {translate("newPassword")}
                </Label>
                <Input
                  id={`password-${user.id}`}
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                />
              </div>
              <ConfirmDialog
                title={translate("resetTitle")}
                description={translate("resetDescription", {
                  name: user.name,
                })}
                confirmLabel={translate("reset")}
                variant="default"
                formId={`reset-password-${user.id}`}
              >
                <Button type="button" size="sm" variant="secondary">
                  <RotateCcw aria-hidden="true" className="size-4" />
                  {translate("reset")}
                </Button>
              </ConfirmDialog>
            </form>
          ) : (
            <p className="text-muted-foreground text-xs">
              {translate("ssoHint")}
            </p>
          )}
        </div>
      </div>

      {!isSelf ? (
        <div className="border-border/60 grid gap-2 border-t pt-4">
          <h3 className="text-sm font-medium">{translate("danger")}</h3>
          <form id={`delete-user-${user.id}`} action={deleteUserAction}>
            <input type="hidden" name="userId" value={user.id} />
            <ConfirmDialog
              title={translate("deleteTitle")}
              description={translate("deleteDescription", {
                name: user.name,
              })}
              confirmLabel={translate("confirmDelete")}
              formId={`delete-user-${user.id}`}
            >
              <Button type="button" size="sm" variant="destructive">
                <Trash2 aria-hidden="true" className="size-4" />
                {translate("deleteUser")}
              </Button>
            </ConfirmDialog>
          </form>
        </div>
      ) : null}

      <SheetFooter className="px-0">
        <Button type="button" onClick={onClose}>
          <Check aria-hidden="true" className="size-4" />
          {translateCommon("done")}
        </Button>
      </SheetFooter>
    </div>
  );
}

export function UsersManager({
  users,
  roles,
  currentUserId,
  canViewRoles,
}: {
  users: UserView[];
  roles: RoleOption[];
  currentUserId: string;
  canViewRoles: boolean;
}) {
  const translate = useTranslations("Admin.users.manager");
  const translatePage = useTranslations("Admin.users");
  const translateForm = useTranslations("Admin.users.form");
  const translateRoles = useTranslations("Admin.roles");
  const translateCallouts = useTranslations("Admin.users.callouts");
  const systemRoleNames = new Set<string>(Object.values(SYSTEM_ROLE_NAMES));
  const roleLabel = (name: string) =>
    systemRoleNames.has(name) ? translateRoles(`systemRoles.${name}`) : name;
  const formatter = useFormatter();
  const { values, setFilter, clearFilters } = useUrlFilters(
    STAFF_FILTER_DEFAULTS,
    { debounceMs: 250, normalize: normalizeStaffFilters },
  );
  const query = values.q;
  const statusFilter = parseStaffStatusFilter(values.status);
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const { rememberTrigger, restoreFocus } = useSheetTriggerFocus();
  const closeEditor = useCallback(() => {
    setEditing(null);
    restoreFocus();
  }, [restoreFocus]);

  const filtered = useMemo(
    () =>
      filterStaffAccounts(users, {
        query,
        status: statusFilter,
      }),
    [users, query, statusFilter],
  );

  const editingUser =
    editing && editing !== "new"
      ? (users.find((user) => user.id === editing.id) ?? null)
      : null;

  // Deriving `open` from the live list means a deleted user auto-closes the
  // editor; this effect also returns focus to the trigger.
  const isOpen = editing === "new" || editingUser !== null;

  useEffect(() => {
    if (editing !== null && !isOpen) {
      restoreFocus();
    }
  }, [editing, isOpen, restoreFocus]);

  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        trailing={
          <Button
            size="sm"
            onClick={(event) => {
              rememberTrigger(event.currentTarget);
              setEditing("new");
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {translate("new")}
          </Button>
        }
      >
        <FilterField
          label={translate("searchAria")}
          htmlFor="users-search"
          className="w-full max-w-xs"
        >
          <Input
            id="users-search"
            placeholder={translate("searchPlaceholder")}
            value={query}
            onChange={(event) => setFilter("q", event.target.value)}
          />
        </FilterField>
        <FilterField
          label={translate("statusFilterLabel")}
          htmlFor="users-status"
          className="w-full sm:w-44"
        >
          <Select
            value={statusFilter || "ALL"}
            onValueChange={(value) =>
              setFilter(
                "status",
                value === "ALL" ? "" : parseStaffStatusFilter(value),
              )
            }
          >
            <SelectTrigger
              id="users-status"
              aria-label={translate("statusFilterAria")}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{translate("allStatuses")}</SelectItem>
              <SelectItem value="ACTIVE">{translate("active")}</SelectItem>
              <SelectItem value="DISABLED">{translate("disabled")}</SelectItem>
            </SelectContent>
          </Select>
        </FilterField>
      </FilterBar>

      <InfoCallout tone="info" title={translateCallouts("rolesTitle")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{translateCallouts("rolesBody")}</span>
          {canViewRoles ? (
            <Button asChild size="sm" variant="outline">
              <NextLink href="/admin/roles">
                {translateCallouts("manageRoles")}
              </NextLink>
            </Button>
          ) : null}
        </div>
      </InfoCallout>

      <DataTableShell
        title={translatePage("cardTitle")}
        description={translatePage("cardDescription")}
      >
        {filtered.length === 0 ? (
          <div className="p-6">
            {users.length === 0 ? (
              <EmptyState
                compact
                icon="students"
                title={translate("empty")}
                description={translateForm("addDescription")}
                action={
                  <Button
                    size="sm"
                    onClick={(event) => {
                      rememberTrigger(event.currentTarget);
                      setEditing("new");
                    }}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    {translate("new")}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                compact
                icon="generic"
                title={translate("noMatch")}
                action={
                  <Button size="sm" variant="outline" onClick={clearFilters}>
                    {translate("clearSearch")}
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translatePage("table.staff")}</TableHead>
                  <TableHead>{translatePage("table.role")}</TableHead>
                  <TableHead>{translatePage("table.status")}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {translatePage("table.added")}
                  </TableHead>
                  <TableHead className="text-end">
                    <span className="sr-only">
                      {translatePage("table.actions")}
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium"
                          aria-hidden="true"
                        >
                          {user.name
                            .split(" ")
                            .map((part) => part.charAt(0))
                            .join("")
                            .slice(0, 2)
                            .toUpperCase()}
                        </span>
                        <div className="flex min-w-0 flex-col">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="truncate text-sm font-medium"
                              dir="auto"
                            >
                              {user.name}
                            </span>
                            {user.id === currentUserId ? (
                              <Badge
                                variant="secondary"
                                className="bg-primary/10 text-primary-text shrink-0 border-transparent text-xs"
                              >
                                {translatePage("you")}
                              </Badge>
                            ) : null}
                          </span>
                          <span
                            className="text-muted-foreground truncate text-xs"
                            dir="auto"
                          >
                            {user.email}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          user.roleName === SYSTEM_ROLE_NAMES.ADMIN
                            ? "bg-primary/10 text-primary-text text-xs"
                            : "text-xs"
                        }
                      >
                        {roleLabel(user.roleName)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          user.disabled
                            ? "bg-muted text-muted-foreground text-xs"
                            : "bg-success/10 text-success-text text-xs"
                        }
                      >
                        {user.disabled
                          ? translate("disabled")
                          : translate("active")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm tabular-nums md:table-cell">
                      {formatter.dateTime(new Date(user.createdAt), {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={(event) => {
                          rememberTrigger(event.currentTarget);
                          setEditing(user);
                        }}
                        aria-label={translate("editAria", {
                          name: user.name,
                        })}
                      >
                        <Pencil aria-hidden="true" className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </DataTableShell>

      <InfoCallout tone="neutral" title={translateCallouts("safetyTitle")}>
        {translateCallouts("safetyBody")}
      </InfoCallout>

      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        {editing === "new" ? (
          <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
            <SheetHeader>
              <SheetTitle>{translateForm("addTitle")}</SheetTitle>
              <SheetDescription>
                {translateForm("addDescription")}
              </SheetDescription>
            </SheetHeader>
            <NewUserForm roles={roles} onClose={closeEditor} />
          </SheetContent>
        ) : editingUser ? (
          <SheetContent
            key={editingUser.id}
            className="w-full overflow-y-auto sm:max-w-lg"
          >
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {editingUser.name}
                {editingUser.id === currentUserId ? (
                  <Badge
                    variant="secondary"
                    className="bg-primary/10 text-primary-text border-transparent text-xs"
                  >
                    {translatePage("you")}
                  </Badge>
                ) : null}
              </SheetTitle>
              <SheetDescription>{editingUser.email}</SheetDescription>
            </SheetHeader>
            <EditUserForm
              user={editingUser}
              roles={roles}
              isSelf={editingUser.id === currentUserId}
              onClose={closeEditor}
            />
          </SheetContent>
        ) : null}
      </Sheet>
    </div>
  );
}

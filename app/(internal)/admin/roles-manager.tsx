"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  Copy,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { InfoCallout } from "@/components/info-callout";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  SYSTEM_ROLE_NAMES,
  summarizeRolePermissions,
} from "@/lib/permissions";
import {
  type RoleActionState,
  createRoleAction,
  deleteRoleAction,
  duplicateRoleAction,
  updateRoleAction,
} from "@/lib/actions/roles";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";
import { filterPermissionGroups } from "@/lib/admin-roles";
import { cn } from "@/lib/utils";

export type RoleView = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  isSystem: boolean;
  userCount: number;
};

const initialState: RoleActionState = undefined;

const COVERAGE_VARIANT = {
  full: "default",
  partial: "secondary",
} as const;

function PermissionSummary({ permissions }: { permissions: string[] }) {
  const translate = useTranslations("Admin.roles");
  const summary = summarizeRolePermissions(permissions);
  const active = summary.filter((group) => group.coverage !== "none");
  const granted = permissions.filter((permission) =>
    (ALL_PERMISSIONS as readonly string[]).includes(permission),
  ).length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground text-xs">
        {translate("editor.permissionsCount", {
          granted,
          total: ALL_PERMISSIONS.length,
        })}
      </span>
      {active.map((group) => (
        <Badge
          key={group.resource}
          variant={COVERAGE_VARIANT[group.coverage as "full" | "partial"]}
          className="text-xs"
        >
          {translate(`groups.${group.resource}`)}
          {group.coverage === "partial"
            ? ` ${group.granted}/${group.total}`
            : ""}
        </Badge>
      ))}
    </div>
  );
}

function checkboxState(
  allChecked: boolean,
  someChecked: boolean,
): boolean | "indeterminate" {
  if (allChecked) return true;
  if (someChecked) return "indeterminate";
  return false;
}

function PermissionMatrix({
  selected,
  onToggle,
  onToggleGroup,
  onToggleAll,
  grantablePermissions,
}: {
  selected: Set<string>;
  onToggle: (key: string) => void;
  onToggleGroup: (keys: string[], next: boolean) => void;
  onToggleAll: (next: boolean) => void;
  grantablePermissions: readonly string[];
}) {
  const translate = useTranslations("Admin.roles");
  const [query, setQuery] = useState("");
  const grantableSet = new Set(grantablePermissions);
  const grantableGroups = PERMISSION_GROUPS.map((group) => ({
    ...group,
    permissions: group.permissions.filter((permission) =>
      grantableSet.has(permission.key),
    ),
  })).filter((group) => group.permissions.length > 0);
  const grantableKeys = grantableGroups.flatMap((group) =>
    group.permissions.map((permission) => permission.key),
  );
  const allChecked =
    grantableKeys.length > 0 && grantableKeys.every((key) => selected.has(key));
  const someChecked = grantableKeys.some((key) => selected.has(key));
  const visibleGroups = filterPermissionGroups(grantableGroups, query, {
    groupLabel: (resource) => translate(`groups.${resource}`),
    permissionLabel: (key) => translate(`permissions.${key}`),
  });

  return (
    <div className="grid gap-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <Checkbox
          checked={checkboxState(allChecked, someChecked)}
          onCheckedChange={(value) => onToggleAll(value === true)}
        />
        {translate("editor.selectAll")}
      </label>

      <div className="relative">
        <Search
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={translate("editor.searchPlaceholder")}
          aria-label={translate("editor.searchAria")}
          className="ps-9"
        />
      </div>

      {visibleGroups.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
          <span className="text-muted-foreground">
            {translate("editor.noMatch")}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setQuery("")}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {translate("editor.clearSearch")}
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          {visibleGroups.map((group) => {
            const keys = group.permissions.map((permission) => permission.key);
            const groupChecked = keys.every((key) => selected.has(key));
            const groupSome = keys.some((key) => selected.has(key));
            return (
              <div
                key={group.resource}
                className="border-border/60 grid gap-2 rounded-md border p-3"
              >
                <label className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={checkboxState(groupChecked, groupSome)}
                    onCheckedChange={(value) =>
                      onToggleGroup(keys, value === true)
                    }
                  />
                  {translate(`groups.${group.resource}`)}
                </label>
                <div className="grid gap-2 ps-6 sm:grid-cols-2">
                  {group.permissions.map((permission) => (
                    <label
                      key={permission.key}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={selected.has(permission.key)}
                        onCheckedChange={() => onToggle(permission.key)}
                      />
                      {translate(`permissions.${permission.key}`)}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type EditorTarget = RoleView | "new";

function RoleEditorSheet({
  target,
  grantablePermissions,
  onClose,
}: {
  target: EditorTarget;
  grantablePermissions: readonly string[];
  onClose: () => void;
}) {
  const translate = useTranslations("Admin.roles");
  const isNew = target === "new";
  const role = isNew ? null : target;
  const roleName =
    role && (Object.values(SYSTEM_ROLE_NAMES) as string[]).includes(role.name)
      ? translate(`systemRoles.${role.name}`)
      : role?.name;
  const isAdmin = role?.name === SYSTEM_ROLE_NAMES.ADMIN;
  const nameLocked = role?.isSystem ?? false;

  const action = isNew ? createRoleAction : updateRoleAction;
  const [state, formAction, isPending] = useActionState(action, initialState);

  let submitLabel: string;
  if (isPending) submitLabel = translate("editor.saving");
  else if (isNew) submitLabel = translate("editor.create");
  else submitLabel = translate("editor.save");
  useActionFeedback(state);
  const closeSheet = useSheetPendingClose(onClose, isPending);

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(role?.permissions ?? []),
  );

  useEffect(() => {
    if (state?.ok) {
      closeSheet();
    }
  }, [state, closeSheet]);

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleGroup(keys: string[], on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  function toggleAll(on: boolean) {
    setSelected(on ? new Set(grantablePermissions) : new Set());
  }

  return (
    <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
      <SheetHeader>
        <SheetTitle>
          {isNew ? translate("editor.createTitle") : roleName}
        </SheetTitle>
        <SheetDescription>
          {isAdmin
            ? translate("editor.adminDescription")
            : translate("editor.description")}
        </SheetDescription>
      </SheetHeader>

      {isAdmin ? (
        <div className="flex flex-1 flex-col gap-4 px-4">
          <PermissionSummary permissions={role?.permissions ?? []} />
          <SheetFooter className="bg-card/95 sticky bottom-0 z-10 -mx-4 mt-auto border-t px-4 py-3 backdrop-blur">
            <Button
              type="button"
              variant="outline"
              onClick={closeSheet}
              disabled={isPending}
            >
              <X aria-hidden="true" className="size-4" />
              {translate("editor.cancel")}
            </Button>
          </SheetFooter>
        </div>
      ) : (
        <ActionForm
          action={formAction}
          className="flex flex-1 flex-col gap-4 px-4"
        >
          {!isNew ? (
            <input type="hidden" name="roleId" value={role?.id} />
          ) : null}
          {[...selected].map((key) => (
            <input key={key} type="hidden" name="permissions" value={key} />
          ))}

          <FormField label={translate("editor.name")} htmlFor="role-name">
            <Input
              id="role-name"
              name="name"
              defaultValue={role?.name ?? ""}
              readOnly={nameLocked}
              aria-readonly={nameLocked || undefined}
              className={nameLocked ? "text-muted-foreground" : undefined}
              maxLength={50}
              required
            />
          </FormField>
          <FormField
            label={translate("editor.descriptionLabel")}
            htmlFor="role-description"
          >
            <Input
              id="role-description"
              name="description"
              defaultValue={role?.description ?? ""}
              maxLength={200}
            />
          </FormField>

          <PermissionMatrix
            selected={selected}
            onToggle={toggle}
            onToggleGroup={toggleGroup}
            onToggleAll={toggleAll}
            grantablePermissions={grantablePermissions}
          />

          <SheetFooter className="bg-card/95 sticky bottom-0 z-10 -mx-4 mt-auto border-t px-4 py-3 backdrop-blur">
            <Button type="submit" disabled={isPending}>
              {isNew ? (
                <Plus aria-hidden="true" className="size-4" />
              ) : (
                <Save aria-hidden="true" className="size-4" />
              )}
              {submitLabel}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={closeSheet}
              disabled={isPending}
            >
              <X aria-hidden="true" className="size-4" />
              {translate("editor.cancel")}
            </Button>
          </SheetFooter>
        </ActionForm>
      )}
    </SheetContent>
  );
}

export function RolesManager({
  roles,
  grantablePermissions,
  manageableRoleIds,
}: {
  roles: RoleView[];
  grantablePermissions: readonly string[];
  manageableRoleIds: readonly string[];
}) {
  const translate = useTranslations("Admin.roles.manager");
  const translateRoles = useTranslations("Admin.roles");
  const manageableIds = useMemo(
    () => new Set(manageableRoleIds),
    [manageableRoleIds],
  );
  const systemRoleNames = new Set<string>(Object.values(SYSTEM_ROLE_NAMES));
  const roleLabel = (name: string) =>
    systemRoleNames.has(name) ? translateRoles(`systemRoles.${name}`) : name;
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const { rememberTrigger, restoreFocus } = useSheetTriggerFocus();
  const closeEditor = useCallback(() => {
    setEditing(null);
    restoreFocus();
  }, [restoreFocus]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return roles;
    return roles.filter((role) =>
      [role.name, role.description ?? ""].some((value) =>
        value.toLowerCase().includes(term),
      ),
    );
  }, [roles, query]);

  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        embedded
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
          label={translate("searchPlaceholder")}
          htmlFor="role-search"
        >
          <Input
            id="role-search"
            placeholder={translate("searchPlaceholder")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full max-w-xs"
          />
        </FilterField>
      </FilterBar>

      <InfoCallout tone="neutral" title={translate("seededTitle")}>
        {translate("seededBody")}
      </InfoCallout>

      {filtered.length === 0 ? (
        <EmptyState icon="generic" title={translate("noMatch")} compact />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((role) => (
            <article
              key={role.id}
              className="bg-card flex min-w-0 flex-col gap-3 rounded-xl border p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">
                      {manageableIds.has(role.id) ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            rememberTrigger(event.currentTarget);
                            setEditing(role);
                          }}
                          className="hover:text-primary-text focus-visible:ring-ring/50 rounded-md text-start outline-none focus-visible:ring-2"
                        >
                          {roleLabel(role.name)}
                        </button>
                      ) : (
                        <span>{roleLabel(role.name)}</span>
                      )}
                    </h3>
                    {role.isSystem ? (
                      <Badge variant="outline" className="text-xs">
                        {translate("system")}
                      </Badge>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "mt-0.5 text-xs",
                      role.description
                        ? "text-muted-foreground"
                        : "text-muted-foreground italic",
                    )}
                    dir="auto"
                  >
                    {role.description ?? translate("noDescription")}
                  </p>
                </div>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {translate("userCount", { count: role.userCount })}
                </span>
              </div>

              <PermissionSummary permissions={role.permissions} />

              <div className="mt-auto flex flex-wrap items-center gap-1 border-t pt-2">
                {manageableIds.has(role.id) ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={(event) => {
                        rememberTrigger(event.currentTarget);
                        setEditing(role);
                      }}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                      {translate("edit")}
                    </Button>
                    <form action={duplicateRoleAction}>
                      <input type="hidden" name="roleId" value={role.id} />
                      <Button type="submit" size="sm" variant="ghost">
                        <Copy aria-hidden="true" className="size-4" />
                        {translate("duplicate")}
                      </Button>
                    </form>
                    {!role.isSystem && role.userCount === 0 ? (
                      <form
                        id={`delete-role-${role.id}`}
                        action={deleteRoleAction}
                      >
                        <input type="hidden" name="roleId" value={role.id} />
                        <ConfirmDialog
                          title={translate("deleteTitle")}
                          description={translate("deleteDescription", {
                            name: role.name,
                          })}
                          confirmLabel={translate("delete")}
                          formId={`delete-role-${role.id}`}
                        >
                          <Button type="button" size="sm" variant="ghost">
                            <Trash2 aria-hidden="true" className="size-4" />
                            {translate("delete")}
                          </Button>
                        </ConfirmDialog>
                      </form>
                    ) : null}
                    {!role.isSystem && role.userCount > 0 ? (
                      <span className="text-muted-foreground ms-1 text-xs">
                        {translate("deleteBlocked")}
                      </span>
                    ) : null}
                  </>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        {editing !== null ? (
          <RoleEditorSheet
            key={editing === "new" ? "new" : editing.id}
            target={editing}
            grantablePermissions={grantablePermissions}
            onClose={closeEditor}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

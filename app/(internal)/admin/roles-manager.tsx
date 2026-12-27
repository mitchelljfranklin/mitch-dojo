"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Copy, Pencil, Plus, Save, Trash2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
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
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";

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
}: {
  selected: Set<string>;
  onToggle: (key: string) => void;
  onToggleGroup: (keys: string[], next: boolean) => void;
  onToggleAll: (next: boolean) => void;
}) {
  const translate = useTranslations("Admin.roles");
  const allChecked = ALL_PERMISSIONS.every((key) => selected.has(key));
  const someChecked = ALL_PERMISSIONS.some((key) => selected.has(key));

  return (
    <div className="grid gap-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <Checkbox
          checked={checkboxState(allChecked, someChecked)}
          onCheckedChange={(value) => onToggleAll(value === true)}
        />
        {translate("editor.selectAll")}
      </label>

      <div className="grid gap-3">
        {PERMISSION_GROUPS.map((group) => {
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
    </div>
  );
}

type EditorTarget = RoleView | "new";

function RoleEditorSheet({
  target,
  onClose,
}: {
  target: EditorTarget;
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

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(role?.permissions ?? []),
  );

  useEffect(() => {
    if (state?.ok) {
      onClose();
    }
  }, [state, onClose]);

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
    setSelected(on ? new Set(ALL_PERMISSIONS) : new Set());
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
          <SheetFooter className="px-0">
            <Button type="button" variant="outline" onClick={onClose}>
              <X aria-hidden="true" className="size-4" />
              {translate("editor.cancel")}
            </Button>
          </SheetFooter>
        </div>
      ) : (
        <form action={formAction} className="flex flex-1 flex-col gap-4 px-4">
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
          />

          <SheetFooter className="px-0">
            <Button type="submit" disabled={isPending}>
              {isNew ? (
                <Plus aria-hidden="true" className="size-4" />
              ) : (
                <Save aria-hidden="true" className="size-4" />
              )}
              {submitLabel}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              <X aria-hidden="true" className="size-4" />
              {translate("editor.cancel")}
            </Button>
          </SheetFooter>
        </form>
      )}
    </SheetContent>
  );
}

export function RolesManager({ roles }: { roles: RoleView[] }) {
  const translate = useTranslations("Admin.roles.manager");
  const translateRoles = useTranslations("Admin.roles");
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
    return roles.filter((role) => role.name.toLowerCase().includes(term));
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

      {filtered.length === 0 ? (
        <EmptyState icon="generic" title={translate("noMatch")} compact />
      ) : (
        <div className="border-border/60 flex flex-col divide-y rounded-lg border">
          {filtered.map((role) => (
            <div
              key={role.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <button
                type="button"
                onClick={(event) => {
                  rememberTrigger(event.currentTarget);
                  setEditing(role);
                }}
                className="hover:text-primary-text focus-visible:ring-ring/50 flex min-w-0 flex-1 flex-col items-start gap-1 rounded-md text-start outline-none focus-visible:ring-2"
              >
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {roleLabel(role.name)}
                  {role.isSystem ? (
                    <Badge variant="outline" className="text-xs">
                      {translate("system")}
                    </Badge>
                  ) : null}
                  <span className="text-muted-foreground text-xs font-normal">
                    {translate("userCount", { count: role.userCount })}
                  </span>
                </span>
                <PermissionSummary permissions={role.permissions} />
              </button>

              <div className="flex shrink-0 flex-wrap items-center gap-1">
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
                {!role.isSystem ? (
                  <form id={`delete-role-${role.id}`} action={deleteRoleAction}>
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
              </div>
            </div>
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
            onClose={closeEditor}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

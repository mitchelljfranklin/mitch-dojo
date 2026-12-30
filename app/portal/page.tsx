import Link from "next/link";
import { cookies, headers } from "next/headers";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  CheckCircle2,
  Download,
  FileSignature,
  LogIn,
  UserRound,
  Wallet,
} from "lucide-react";

import { LearnerHeader } from "@/components/learning/learner-header";
import { LearnerIdleTimer } from "@/components/learner-idle-timer";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getClientIp } from "@/lib/client-ip";
import { getLearnerSession } from "@/lib/learner-auth";
import { rateLimit } from "@/lib/rate-limit";
import {
  getPortalAttendance,
  getPortalContact,
  getPortalInvoices,
  getPortalNextGradingEvent,
  getPortalStudent,
  getPortalUpcomingSessions,
} from "@/lib/db/portal";
import { getStudentBeltProgress } from "@/lib/db/belts";
import { getPortalAccess } from "@/lib/portal-access";
import { todayCalendarDateUtc } from "@/lib/calendar-date";
import { countryName, isValidCountryCode } from "@/lib/countries";
import { getStudentAgreementStatuses } from "@/lib/db/agreements";
import {
  buildPortalChecklist,
  countOverdueInvoices,
} from "@/lib/portal-insights";
import { PortalAgreementSignSheet } from "./agreement-sign-sheet";
import { PortalLegacyHashRedirect } from "./legacy-hash-redirect";
import { PortalNextClassCard, PortalProgressCard } from "./portal-cards";
import { PORTAL_CHILD_COOKIE, resolvePortalChildId } from "@/lib/portal-child";
import { PortalChildSwitcher } from "./child-switcher";
import { PortalContactForm, PortalPreferencesForm } from "./contact-form";
import { getMembershipsSettings, getOperationsSettings } from "@/lib/settings";
import { portalSignOutAction } from "./sign-out";
import { cn } from "@/lib/utils";
import {
  buildPortalHref,
  parsePortalTab,
  type PortalTab,
} from "@/lib/portal-tabs";
import { firstQueryParam, normalizeSearchParams } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Portal");
  return {
    title: translate("metaTitle"),
    robots: { index: false, follow: false },
  };
}

const PORTAL_LOADS_PER_MIN = 30;

const STUDENT_STATUS_TONES: Record<string, string> = {
  TRIAL: "bg-info/10 text-info-text",
  ACTIVE: "bg-success/10 text-success-text",
  INACTIVE: "bg-muted text-muted-foreground",
  ALUMNI: "bg-secondary text-secondary-foreground",
};

const ATTENDANCE_TONES: Record<string, string> = {
  PRESENT: "bg-success/10 text-success-text",
  LATE: "bg-warning/10 text-warning-text",
  EXCUSED: "bg-muted text-muted-foreground",
  ABSENT: "bg-destructive/10 text-destructive-text",
};

const PENDING_AGREEMENT_TONE = "bg-warning/10 text-warning-text";

type PortalPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PortalPage({ searchParams }: PortalPageProps) {
  const query = normalizeSearchParams(await searchParams);
  const activeTab = parsePortalTab(query.tab);
  const rawError = firstQueryParam(query.error);
  const rawChildQuery = firstQueryParam(query.child);
  const translate = await getTranslations("Portal");
  const translateLearner = await getTranslations("Learner.login");
  const translateAccount = await getTranslations("Learner.account");
  const formatter = await getFormatter();
  const locale = await getLocale();
  const learnerSession = await getLearnerSession();
  const showAccount = Boolean(learnerSession);
  const cookieStore = await cookies();
  const hasPortalCookie = Boolean(cookieStore.get("portal_token")?.value);

  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("portal-page", clientIp, PORTAL_LOADS_PER_MIN)) {
    return (
      <PortalShell
        signedIn={showAccount || hasPortalCookie}
        showAccount={showAccount}
      >
        <PortalNotice
          title={translate("rateLimitedTitle")}
          description={translate("rateLimitedDescription")}
        />
      </PortalShell>
    );
  }

  const access = await getPortalAccess(learnerSession);

  if (!access) {
    if (showAccount) {
      return (
        <PortalShell signedIn showAccount>
          <SectionCard
            header={
              <div className="border-border/60 border-b px-6 py-4">
                <h1 className="text-lg font-semibold tracking-tight">
                  {translate("noMembersTitle")}
                </h1>
                <p className="text-muted-foreground mt-0.5 text-sm">
                  {translate("noMembersDescription")}
                </p>
              </div>
            }
          >
            <Button asChild size="sm">
              <Link href="/learn/account">
                <UserRound className="size-4" aria-hidden="true" />
                {translateAccount("title")}
              </Link>
            </Button>
          </SectionCard>
        </PortalShell>
      );
    }
    return (
      <PortalShell signedIn={false} showAccount={false}>
        <SectionCard
          header={
            <div className="border-border/60 border-b px-6 py-4">
              <h1 className="text-lg font-semibold tracking-tight">
                {translate("accessTitle")}
              </h1>
              <p className="text-muted-foreground mt-0.5 text-sm">
                {rawError === "rate"
                  ? translate("accessRate")
                  : translate("accessExpired")}
              </p>
            </div>
          }
        >
          <Button asChild size="sm">
            <Link href="/portal/sign-in">
              <LogIn className="size-4" aria-hidden="true" />
              {translateLearner("signIn")}
            </Link>
          </Button>
        </SectionCard>
      </PortalShell>
    );
  }

  // A household account/token shows all of a family's children; one child is
  // selected at a time via ?child= (or the last-viewed cookie). A student
  // account/token has one child.
  const children = access.students;
  const defaultStudentId = children[0]?.id ?? null;

  if (!defaultStudentId) {
    return (
      <PortalShell signedIn showAccount={showAccount}>
        <PortalNotice
          title={translate("noMembersTitle")}
          description={translate("noMembersDescription")}
        />
      </PortalShell>
    );
  }

  const requestedChildId =
    rawChildQuery || cookieStore.get(PORTAL_CHILD_COOKIE)?.value;
  const activeChildId = resolvePortalChildId(children, requestedChildId);
  if (!activeChildId) {
    return (
      <PortalShell signedIn showAccount={showAccount}>
        <PortalNotice
          title={translate("noMembersTitle")}
          description={translate("noMembersDescription")}
        />
      </PortalShell>
    );
  }

  const childForTabLinks = rawChildQuery ? activeChildId : undefined;
  const tabHref = (tab: PortalTab) =>
    buildPortalHref({ tab, childId: childForTabLinks });

  const [
    student,
    upcoming,
    attendance,
    invoices,
    agreementStatuses,
    contact,
    beltProgress,
    nextGrading,
    { currency },
  ] = await Promise.all([
    getPortalStudent(activeChildId),
    getPortalUpcomingSessions(activeChildId),
    getPortalAttendance(activeChildId),
    getPortalInvoices(activeChildId),
    getStudentAgreementStatuses(activeChildId),
    getPortalContact(activeChildId),
    getStudentBeltProgress(activeChildId),
    getPortalNextGradingEvent(activeChildId),
    getMembershipsSettings(),
  ]);

  if (!student) {
    return (
      <PortalShell signedIn showAccount={showAccount}>
        <PortalNotice
          title={translate("notFoundTitle")}
          description={translate("notFoundDescription")}
        />
      </PortalShell>
    );
  }

  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatLocalDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  const formatWeekday = (value: Date) =>
    formatter.dateTime(value, { weekday: "short", timeZone: "UTC" });
  const todayUtc = todayCalendarDateUtc();
  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };

  const fullName = `${student.firstName} ${student.lastName}`;
  const nextClass = upcoming[0] ?? null;
  const laterClasses = upcoming.slice(1);
  const overdueCount = countOverdueInvoices(invoices.rows, todayUtc);
  const checklist = buildPortalChecklist({
    agreementStatuses,
    outstandingCents: invoices.outstandingCents,
    overdueCount,
    contact: contact ?? { email: null, phone: null },
  });
  const outstandingAgreements = agreementStatuses.filter(
    (status) => !status.signed,
  );
  const signedAgreements = agreementStatuses.filter(
    (status) => status.signed && !status.reSignRequired,
  );
  const openInvoiceCount = invoices.rows.filter(
    (invoice) =>
      invoice.status === "OPEN" && invoice.totalCents > invoice.paidCents,
  ).length;
  const primaryLocation =
    student.locations.find((link) => link.isPrimary) ??
    student.locations[0] ??
    null;
  const countryLabel =
    contact?.country && isValidCountryCode(contact.country)
      ? countryName(contact.country, locale)
      : null;
  const tabItems: {
    key: PortalTab;
    label: string;
    count: number;
    tone?: "warning";
  }[] = [
    {
      key: "overview",
      label: translate("tabs.overview"),
      count: checklist.length,
      tone: checklist.length > 0 ? "warning" : undefined,
    },
    {
      key: "classes",
      label: translate("tabs.classes"),
      count: upcoming.length,
    },
    { key: "progress", label: translate("tabs.progress"), count: 0 },
    {
      key: "billing",
      label: translate("tabs.billing"),
      count: openInvoiceCount,
      tone: openInvoiceCount > 0 ? "warning" : undefined,
    },
    {
      key: "documents",
      label: translate("tabs.documents"),
      count: outstandingAgreements.length,
      tone: outstandingAgreements.length > 0 ? "warning" : undefined,
    },
    { key: "details", label: translate("tabs.details"), count: 0 },
  ];

  return (
    <PortalShell signedIn showAccount={showAccount}>
      <div className="flex flex-col gap-6">
        <PageHeader
          icon={UserRound}
          title={fullName}
          description={translate("greeting", {
            name: student.firstName,
            date: formatLocalDay(student.joinedAt),
          })}
          meta={
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className={cn(
                  "text-xs",
                  STUDENT_STATUS_TONES[student.status] ??
                    "bg-secondary text-secondary-foreground",
                )}
              >
                {translate(`statuses.student.${student.status}`)}
              </Badge>
              {student.disciplines.map((link) => (
                <Badge
                  key={link.disciplineId ?? link.discipline.name}
                  variant="outline"
                  dir="auto"
                >
                  {link.discipline.name}
                </Badge>
              ))}
              {student.locations.map((link) => (
                <Badge key={link.locationId} variant="outline" dir="auto">
                  {link.location.name}
                </Badge>
              ))}
            </div>
          }
        />

        {children.length > 1 ? (
          <PortalChildSwitcher
            members={children}
            activeChildId={activeChildId}
            activeTab={activeTab}
          />
        ) : null}

        <PortalLegacyHashRedirect activeTab={activeTab} />

        <nav
          aria-label={translate("tabs.label")}
          className="border-border/60 bg-card flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border p-1 shadow-sm"
        >
          {tabItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <Link
                key={item.key}
                href={tabHref(item.key)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                  isActive
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                {item.label}
                {item.count > 0 ? (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                        item.tone === "warning"
                          ? "bg-warning/10 text-warning-text"
                          : "bg-muted-foreground/10 text-muted-foreground",
                      )}
                    >
                      {item.count}
                    </span>
                    <span className="sr-only">
                      ,{" "}
                      {translate(
                        item.tone === "warning"
                          ? "tabs.attentionCount"
                          : "tabs.upcomingCount",
                        { count: item.count },
                      )}
                    </span>
                  </>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div
          role="region"
          aria-label={translate(`tabs.${activeTab}`)}
          className="flex flex-col gap-4"
        >
          {activeTab === "overview" || activeTab === "classes" ? (
            <PortalNextClassCard
              nextClass={nextClass}
              actions={
                activeTab === "overview" ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={tabHref("classes")}>
                      {translate("overview.classesAction")}
                    </Link>
                  </Button>
                ) : upcoming.length > 0 ? (
                  <Button asChild variant="outline" size="sm">
                    <a href="/portal/calendar" download>
                      <CalendarDays className="size-4" aria-hidden="true" />
                      {translate("addToCalendar")}
                    </a>
                  </Button>
                ) : undefined
              }
            />
          ) : null}

          {activeTab === "overview" ? (
            <>
              <SectionCard
                id="attention"
                title={translate("attention.title")}
                description={translate("attention.description")}
              >
                {checklist.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm">
                    <CheckCircle2
                      className="text-success-text size-4 shrink-0"
                      aria-hidden="true"
                    />
                    {translate("attention.allClear")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {checklist.map((item) => {
                      if (item.kind === "agreements") {
                        const allUpdated =
                          item.updatedCount > 0 &&
                          item.updatedCount === item.pendingCount;
                        return (
                          <li
                            key={item.kind}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <FileSignature
                                className="text-warning-text mt-0.5 size-4 shrink-0"
                                aria-hidden="true"
                              />
                              <div className="flex flex-col gap-0.5">
                                <span className="font-medium">
                                  {allUpdated
                                    ? translate("attention.agreementUpdated", {
                                        count: item.updatedCount,
                                      })
                                    : translate("attention.agreementNeeded", {
                                        count: item.pendingCount,
                                      })}
                                </span>
                                {!allUpdated && item.updatedCount > 0 ? (
                                  <span className="text-muted-foreground text-xs">
                                    {translate(
                                      "attention.agreementUpdatedNote",
                                      {
                                        count: item.updatedCount,
                                      },
                                    )}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <Button asChild variant="outline" size="sm">
                              <Link href={tabHref("documents")}>
                                {translate("attention.actionAgreements")}
                              </Link>
                            </Button>
                          </li>
                        );
                      }
                      if (item.kind === "balance") {
                        return (
                          <li
                            key={item.kind}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <Wallet
                                className="text-warning-text mt-0.5 size-4 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="font-medium tabular-nums">
                                {item.overdueCount > 0
                                  ? translate("attention.balanceOverdue", {
                                      amount: money(item.outstandingCents),
                                      count: item.overdueCount,
                                    })
                                  : translate("attention.balanceDue", {
                                      amount: money(item.outstandingCents),
                                    })}
                              </span>
                            </div>
                            <Button asChild variant="outline" size="sm">
                              <Link href={tabHref("billing")}>
                                {translate("attention.actionBalance")}
                              </Link>
                            </Button>
                          </li>
                        );
                      }
                      const contactMessage =
                        item.missing.length === 2
                          ? translate("attention.contactMissingBoth")
                          : item.missing[0] === "email"
                            ? translate("attention.contactMissingEmail")
                            : translate("attention.contactMissingPhone");
                      return (
                        <li
                          key={item.kind}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <UserRound
                              className="text-warning-text mt-0.5 size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="font-medium">
                              {contactMessage}
                            </span>
                          </div>
                          <Button asChild variant="outline" size="sm">
                            <Link href={tabHref("details")}>
                              {translate("attention.actionContact")}
                            </Link>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
                <PortalProgressCard
                  beltProgress={beltProgress}
                  nextGrading={nextGrading}
                  totalClasses={attendance.total}
                />
                <SectionCard
                  title={translate("account.title")}
                  actions={
                    <Button asChild variant="outline" size="sm">
                      <Link href={tabHref("billing")}>
                        {translate("overview.billingAction")}
                      </Link>
                    </Button>
                  }
                >
                  {invoices.outstandingCents > 0 ? (
                    <div className="flex flex-col gap-1 text-sm">
                      <span className="font-medium tabular-nums">
                        {translate("account.outstanding")}:{" "}
                        {money(invoices.outstandingCents)}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {translate("account.balance")}
                      </span>
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-sm">
                      {invoices.rows.length === 0
                        ? translate("account.none")
                        : translate("account.square")}
                    </p>
                  )}
                </SectionCard>
              </div>
            </>
          ) : null}

          {activeTab === "classes" ? (
            <>
              <SectionCard
                id="upcoming"
                title={translate("upcoming.title")}
                description={translate("upcoming.description")}
              >
                <div className="flex flex-col gap-2">
                  {laterClasses.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {upcoming.length === 0
                        ? translate("upcoming.none")
                        : translate("upcoming.noneMore")}
                    </p>
                  ) : (
                    laterClasses.slice(0, 6).map((session) => (
                      <div
                        key={session.id}
                        className="flex items-start justify-between gap-3 rounded-md border p-3 text-sm"
                      >
                        <div className="flex min-w-0 flex-col">
                          <span className="font-medium" dir="auto">
                            {session.courseName}
                          </span>
                          <span
                            className="text-muted-foreground text-xs"
                            dir="auto"
                          >
                            {formatDay(session.date)} ·{" "}
                            {formatWeekday(session.date)} {session.startTime}–
                            {session.endTime}
                            {session.trainerName
                              ? ` · ${session.trainerName}`
                              : ""}
                          </span>
                        </div>
                        <span
                          className="text-muted-foreground shrink-0 text-end text-xs"
                          dir="auto"
                        >
                          {session.locationName}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </SectionCard>
            </>
          ) : null}

          {activeTab === "progress" ? (
            <>
              <PortalProgressCard
                beltProgress={beltProgress}
                nextGrading={nextGrading}
                totalClasses={attendance.total}
              />
              <SectionCard
                id="attendance"
                title={translate("attendance.title")}
                description={translate("attendance.description")}
              >
                <div className="flex flex-col gap-2">
                  {attendance.recent.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {translate("attendance.none")}
                    </p>
                  ) : (
                    attendance.recent.map((row, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm"
                      >
                        <div className="flex min-w-0 flex-col">
                          <span dir="auto">{row.courseName}</span>
                          <span className="text-muted-foreground text-xs">
                            {formatDay(row.date)}
                          </span>
                        </div>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-xs",
                            ATTENDANCE_TONES[row.status] ??
                              "bg-secondary text-secondary-foreground",
                          )}
                        >
                          {translate(`statuses.attendance.${row.status}`)}
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </SectionCard>
            </>
          ) : null}

          {activeTab === "billing" ? (
            <>
              <SectionCard
                id="account"
                title={translate("account.title")}
                description={
                  invoices.outstandingCents > 0
                    ? translate("account.balance")
                    : translate("account.square")
                }
              >
                <div className="flex flex-col gap-2">
                  {invoices.rows.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {translate("account.none")}
                    </p>
                  ) : (
                    <>
                      {invoices.rows.slice(0, 5).map((invoice) => {
                        const isOverdue =
                          invoice.status === "OPEN" &&
                          invoice.dueDate.getTime() < todayUtc.getTime();
                        const statusLabel =
                          invoice.status === "PAID"
                            ? translate("account.paid")
                            : invoice.status === "VOID"
                              ? translate("account.void")
                              : isOverdue
                                ? translate("account.overdue")
                                : translate("account.open");
                        const statusTone =
                          invoice.status === "PAID"
                            ? "bg-success/10 text-success-text"
                            : invoice.status === "VOID"
                              ? "bg-muted text-muted-foreground"
                              : isOverdue
                                ? "bg-warning/10 text-warning-text"
                                : "bg-info/10 text-info-text";
                        const balanceCents =
                          invoice.totalCents - invoice.paidCents;
                        return (
                          <div
                            key={invoice.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                          >
                            <div className="flex flex-col">
                              <span className="text-sm font-medium tabular-nums">
                                <span className="font-mono text-xs">
                                  #{invoice.number}
                                </span>{" "}
                                · {money(invoice.totalCents)}
                              </span>
                              <span className="text-muted-foreground text-xs">
                                {translate("account.issuedDue", {
                                  issued: formatDay(invoice.issueDate),
                                  due: formatDay(invoice.dueDate),
                                })}
                              </span>
                              {invoice.status === "OPEN" &&
                              invoice.paidCents > 0 ? (
                                <span className="text-muted-foreground text-xs tabular-nums">
                                  {translate("account.balanceRemaining", {
                                    amount: money(balanceCents),
                                  })}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant="secondary"
                                className={cn("text-xs", statusTone)}
                              >
                                {statusLabel}
                              </Badge>
                              <Button asChild variant="link" size="xs">
                                <a
                                  href={`/portal/invoice/${invoice.id}`}
                                  download
                                  aria-label={translate(
                                    "account.downloadPdfAria",
                                    {
                                      number: invoice.number,
                                    },
                                  )}
                                >
                                  <Download
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                  {translate("account.pdf")}
                                </a>
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                      {invoices.outstandingCents > 0 ? (
                        <div className="flex justify-between border-t pt-2 text-sm font-medium">
                          <span>{translate("account.outstanding")}</span>
                          <span className="tabular-nums">
                            {money(invoices.outstandingCents)}
                          </span>
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </SectionCard>
            </>
          ) : null}

          {activeTab === "documents" ? (
            <>
              <SectionCard
                id="documents"
                title={translate("documents.title")}
                description={translate("documents.description")}
              >
                <div className="flex flex-col gap-6">
                  <div className="flex flex-col gap-3">
                    <h3 className="text-sm font-medium">
                      {translate("documents.actionNeeded")}
                    </h3>
                    {agreementStatuses.length === 0 ? (
                      <p className="text-muted-foreground text-sm">
                        {translate("documents.none")}
                      </p>
                    ) : outstandingAgreements.length === 0 ? (
                      <p className="flex items-center gap-2 text-sm">
                        <CheckCircle2
                          className="text-success-text size-4 shrink-0"
                          aria-hidden="true"
                        />
                        {translate("documents.allSigned")}
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-3">
                        {outstandingAgreements.map((status) => (
                          <li
                            key={status.documentId}
                            className="flex flex-col gap-2 rounded-lg border p-4 text-sm"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium" dir="auto">
                                {status.title}
                              </span>
                              {status.reSignRequired ? (
                                <Badge
                                  variant="secondary"
                                  className={cn(
                                    "text-xs",
                                    PENDING_AGREEMENT_TONE,
                                  )}
                                >
                                  {translate("documents.updated")}
                                </Badge>
                              ) : (
                                <Badge
                                  variant="secondary"
                                  className={cn(
                                    "text-xs",
                                    PENDING_AGREEMENT_TONE,
                                  )}
                                >
                                  {translate("documents.needed")}
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-xs">
                                {translate("documents.version", {
                                  version: status.activeVersion,
                                })}
                              </Badge>
                            </div>
                            {status.reSignRequired ? (
                              <>
                                <p className="text-muted-foreground">
                                  {translate("documents.reSignContext", {
                                    signedVersion: status.signedVersion ?? 0,
                                    activeVersion: status.activeVersion,
                                  })}
                                </p>
                                <p className="text-muted-foreground text-xs">
                                  {translate("documents.replacesPrevious")}
                                </p>
                              </>
                            ) : (
                              <p className="text-muted-foreground">
                                {translate("documents.unsignedContext")}
                              </p>
                            )}
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <PortalAgreementSignSheet
                                documentId={status.documentId}
                                title={status.title}
                                bodyMarkdown={status.bodyMarkdown}
                                activeVersion={status.activeVersion}
                                studentId={activeChildId}
                                studentName={fullName}
                              />
                              <Button asChild variant="outline" size="sm">
                                <a
                                  href={`/portal/agreement/${status.documentId}?studentId=${activeChildId}`}
                                  download
                                  aria-label={translate(
                                    "documents.downloadAria",
                                    {
                                      title: status.title,
                                    },
                                  )}
                                >
                                  <Download
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                  {status.reSignRequired
                                    ? translate("documents.downloadSignedCopy")
                                    : translate("documents.download")}
                                </a>
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="border-border/60 flex flex-col gap-3 border-t pt-4">
                    <div>
                      <h3 className="text-sm font-medium">
                        {translate("documents.signedCurrent")}
                      </h3>
                      <p className="text-muted-foreground text-xs">
                        {translate("documents.signedCurrentDescription")}
                      </p>
                    </div>
                    {signedAgreements.length === 0 ? (
                      <p className="text-muted-foreground text-sm">
                        {translate("documents.signedNone")}
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {signedAgreements.map((status) => (
                          <li
                            key={status.documentId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                          >
                            <div className="flex min-w-0 flex-col">
                              <span className="font-medium" dir="auto">
                                {status.title}
                              </span>
                              <span
                                className="text-muted-foreground text-xs"
                                dir="auto"
                              >
                                {translate("documents.signedVersionMeta", {
                                  version:
                                    status.signedVersion ??
                                    status.activeVersion,
                                  date: formatLocalDay(status.signedAt!),
                                  name: status.signedByName ?? "",
                                })}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant="secondary"
                                className="bg-success/10 text-success-text text-xs"
                              >
                                {translate("documents.current")}
                              </Badge>
                              <Button asChild variant="outline" size="sm">
                                <a
                                  href={`/portal/agreement/${status.documentId}?studentId=${activeChildId}`}
                                  download
                                  aria-label={translate(
                                    "documents.downloadAria",
                                    {
                                      title: status.title,
                                    },
                                  )}
                                >
                                  <Download
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                  {translate("documents.pdf")}
                                </a>
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </SectionCard>
            </>
          ) : null}

          {activeTab === "details" ? (
            <>
              <div
                id="details"
                className="grid scroll-mt-4 gap-4 lg:grid-cols-3 lg:items-start"
              >
                {contact ? (
                  <SectionCard
                    className="lg:col-span-2"
                    title={translate("details.title")}
                    description={translate("details.description")}
                  >
                    <div className="flex flex-col gap-8">
                      <PortalContactForm
                        contact={contact}
                        countryLabel={countryLabel}
                      />
                      <div className="border-border/60 border-t pt-6">
                        <h3 className="mb-2 text-sm font-medium">
                          {translate("details.emailPreferences")}
                        </h3>
                        <PortalPreferencesForm
                          studentId={contact.studentId}
                          emailOptOut={contact.emailOptOut}
                        />
                      </div>
                    </div>
                  </SectionCard>
                ) : null}
                <SectionCard
                  id="record"
                  title={translate("record.title")}
                  description={translate("record.description")}
                >
                  <dl className="flex flex-col gap-3 text-sm">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground tracking-label text-xs font-semibold uppercase">
                        {translate("record.name")}
                      </dt>
                      <dd className="font-medium" dir="auto">
                        {fullName}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground tracking-label text-xs font-semibold uppercase">
                        {translate("record.status")}
                      </dt>
                      <dd>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-xs",
                            STUDENT_STATUS_TONES[student.status] ??
                              "bg-secondary text-secondary-foreground",
                          )}
                        >
                          {translate(`statuses.student.${student.status}`)}
                        </Badge>
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground tracking-label text-xs font-semibold uppercase">
                        {translate("record.disciplines")}
                      </dt>
                      <dd dir="auto">
                        {student.disciplines.length > 0
                          ? student.disciplines
                              .map((link) => link.discipline.name)
                              .join(", ")
                          : translate("record.notSet")}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-muted-foreground tracking-label text-xs font-semibold uppercase">
                        {translate("record.primaryDojo")}
                      </dt>
                      <dd dir="auto">
                        {primaryLocation
                          ? primaryLocation.location.name
                          : translate("record.notSet")}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-muted-foreground mt-4 border-t pt-3 text-xs">
                    {translate("record.note")}
                  </p>
                </SectionCard>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </PortalShell>
  );
}

function PortalNotice({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <SectionCard
      flush
      header={
        <div className="border-border/60 border-b px-6 py-4">
          <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
          <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>
        </div>
      }
    >
      <></>
    </SectionCard>
  );
}

async function PortalShell({
  children,
  signedIn = false,
  showAccount = false,
}: {
  children: React.ReactNode;
  signedIn?: boolean;
  showAccount?: boolean;
}) {
  const sessionTimeoutMinutes = showAccount
    ? (await getOperationsSettings()).sessionTimeoutMinutes
    : 0;
  return (
    <div className="min-h-svh">
      {showAccount ? (
        <LearnerIdleTimer
          timeoutMinutes={sessionTimeoutMinutes}
          signOutAction={portalSignOutAction}
        />
      ) : null}
      <LearnerHeader
        active="portal"
        signOutAction={portalSignOutAction}
        showAccount={showAccount}
        showSignOut={signedIn}
      />
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-6" id="main-content">
        {children}
      </main>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  CircleStop,
  ExternalLink,
  FileDown,
  Pencil,
  RotateCcw,
  Trash2,
  UserRound,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { ScoreRing } from "@/components/score-ring";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { InfoCallout } from "@/components/info-callout";
import { ProgressBar } from "@/components/progress-bar";
import { StudentAttachments } from "@/components/student-attachments";
import { PastAttendanceSheet } from "@/components/past-attendance-sheet";
import { deleteStudentAction } from "@/lib/actions/students";
import { deletePromotionAction } from "@/lib/actions/belts";
import {
  parseStudentDetailTab,
  type StudentDetailTab,
  type StudentStatus,
} from "@/lib/schemas/student";
import { cn, incidentSeverityTintClass } from "@/lib/utils";
import { calculateAge, isAdult } from "@/lib/age";
import { getStudentAgreementStatuses } from "@/lib/db/agreements";
import { listStudentIncidents } from "@/lib/db/incidents";
import { getStudentAttendanceRate } from "@/lib/db/reports";
import { RecordSignatureSheet } from "@/components/record-signature-sheet";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getStudent } from "@/lib/db/students";
import { getStudentHousehold } from "@/lib/db/households";
import { getStudentRecentAttendance } from "@/lib/db/attendance";
import { getStudentBeltHistory, getStudentBeltProgress } from "@/lib/db/belts";
import {
  getStudentDetailAccess,
  resolveStudentDetailTab,
} from "@/lib/student-detail-access";
import { listCoursesForStudent } from "@/lib/db/courses";
import { countryName } from "@/lib/countries";
import {
  endEnrollmentAction,
  resumeEnrollmentAction,
} from "@/lib/actions/memberships";
import {
  getStudentSuspension,
  listActivePlansForSelection,
  listStudentEnrollments,
} from "@/lib/db/memberships";
import { getMembershipsSettings } from "@/lib/settings";
import { prisma } from "@/lib/prisma";

import { EnrollStudentSheet } from "./enroll-student-sheet";
import { PauseEnrollmentSheet } from "./pause-enrollment-sheet";
import { LearnerAccessCard } from "@/components/learner-access-card";
import { LearnerInviteButton } from "@/components/learner-invite-button";
import { getStudentLearnerAccess } from "@/lib/db/learners";

import { PortalLinkButton } from "./portal-link-button";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

type StudentDetailPageProps = {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

const STUDENT_STATUS_CLASSES: Record<StudentStatus, string> = {
  TRIAL: "bg-info/10 text-info-text",
  ACTIVE: "bg-success/10 text-success-text",
  INACTIVE: "bg-muted text-muted-foreground",
  ALUMNI: "bg-secondary text-secondary-foreground",
};

const ENROLLMENT_STATUS_CLASSES: Record<"ACTIVE" | "PAUSED" | "ENDED", string> =
  {
    ACTIVE: "bg-success/10 text-success-text",
    PAUSED: "bg-warning/10 text-warning-text",
    ENDED: "bg-muted text-muted-foreground",
  };

const ATTENDANCE_STATUS_CLASSES: Record<
  "PRESENT" | "LATE" | "EXCUSED" | "ABSENT",
  string
> = {
  PRESENT: "bg-success/10 text-success-text",
  LATE: "bg-warning/10 text-warning-text",
  EXCUSED: "bg-muted text-muted-foreground",
  ABSENT: "bg-destructive/10 text-destructive-text",
};

const INVOICE_STATUS_CLASSES: Record<"OPEN" | "PAID" | "VOID", string> = {
  OPEN: "bg-info/10 text-info-text",
  PAID: "bg-success/10 text-success-text",
  VOID: "bg-muted text-muted-foreground",
};

function DetailRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-end" dir="auto">
        {value}
      </span>
    </div>
  );
}

export default async function StudentDetailPage({
  params,
  searchParams,
}: StudentDetailPageProps) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const translate = await getTranslations("Students");
  const translateDetail = await getTranslations("Students.detail");
  const translateInvoices = await getTranslations("Memberships.invoices");
  const formatter = await getFormatter();
  const locale = await getLocale();
  const canEdit = hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);
  const canInviteToLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_INVITE,
  );
  const canManageLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const canViewMedical = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_MEDICAL,
  );
  const canDelete = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_DELETE,
  );
  const canDeleteBelts = hasPermission(
    user.permissions,
    PERMISSIONS.BELTS_EDIT,
  );
  const canMarkAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_MARK,
  );
  const canManageMemberships = hasPermission(
    user.permissions,
    PERMISSIONS.MEMBERSHIPS_EDIT,
  );
  const canViewIncidents = hasPermission(
    user.permissions,
    PERMISSIONS.INCIDENTS_VIEW,
  );
  const detailAccess = getStudentDetailAccess(user.permissions);
  const canViewAttendance = detailAccess.canViewAttendance;
  const canViewBelts = detailAccess.canViewBelts;
  const canViewAttendanceRate = detailAccess.canViewAttendanceRate;
  const canViewLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_VIEW,
  );

  const { studentId } = await params;
  const query = normalizeSearchParams(await searchParams);
  const requestedTab = parseStudentDetailTab(query.tab);
  const [
    student,
    attachments,
    recentAttendance,
    beltHistory,
    backfillCourses,
    agreementStatuses,
    household,
    incidents,
    attendanceRate,
    learnerAccess,
    attendanceTotal,
  ] = await Promise.all([
    getStudent(studentId),
    prisma.attachment.findMany({
      where: { entityType: "Student", entityId: studentId },
      orderBy: { createdAt: "desc" },
    }),
    canViewAttendance
      ? getStudentRecentAttendance(studentId)
      : Promise.resolve([]),
    canViewBelts ? getStudentBeltHistory(studentId) : Promise.resolve([]),
    canMarkAttendance && canViewAttendance
      ? listCoursesForStudent(studentId)
      : Promise.resolve([]),
    getStudentAgreementStatuses(studentId),
    getStudentHousehold(studentId),
    canViewIncidents ? listStudentIncidents(studentId) : Promise.resolve([]),
    canViewAttendanceRate
      ? getStudentAttendanceRate(studentId, 90)
      : Promise.resolve(null),
    canInviteToLearning || canManageLearning || canViewLearning
      ? getStudentLearnerAccess(studentId)
      : Promise.resolve(null),
    canViewAttendance
      ? prisma.attendance.count({ where: { studentId } })
      : Promise.resolve(0),
  ]);
  if (!student) {
    notFound();
  }
  const accessResolvedTab = resolveStudentDetailTab(requestedTab, {
    canViewAttendance,
    canViewBelts,
  });
  const activeTab: StudentDetailTab =
    accessResolvedTab === "incidents" && !canViewIncidents
      ? "overview"
      : accessResolvedTab;
  const now = new Date();
  const studentAge = student.dateOfBirth
    ? calculateAge(student.dateOfBirth, now)
    : null;
  const studentIsAdult = student.dateOfBirth
    ? isAdult(student.dateOfBirth, now)
    : null;
  const [beltProgress, latestPortalLink] = await Promise.all([
    canViewBelts ? getStudentBeltProgress(studentId) : Promise.resolve([]),
    prisma.portalToken.findFirst({
      where: {
        OR: household
          ? [{ studentId }, { householdId: household.id }]
          : [{ studentId }],
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, expiresAt: true },
    }),
  ]);
  const medicalAlertItems = canViewMedical
    ? [
        {
          label: translateDetail("conditions"),
          value: student.medicalConditions,
        },
        {
          label: translateDetail("medications"),
          value: student.medicalMedications,
        },
        {
          label: translateDetail("injuries"),
          value: student.medicalInjuries,
        },
      ].filter((item): item is { label: string; value: string } =>
        Boolean(item.value && item.value.trim().length > 0),
      )
    : [];
  const signedAgreementCount = agreementStatuses.filter(
    (status) => status.signed,
  ).length;
  const unsignedAgreementCount = agreementStatuses.filter(
    (status) => !status.signed && !status.reSignRequired,
  ).length;
  const reSignAgreementCount = agreementStatuses.filter(
    (status) => status.reSignRequired,
  ).length;
  const agreementsOutstanding = unsignedAgreementCount + reSignAgreementCount;
  const portalLinkActive = Boolean(
    latestPortalLink && latestPortalLink.expiresAt > now,
  );
  const learningAccountSummary =
    learnerAccess === null
      ? null
      : learnerAccess.accounts.length > 0
        ? translateDetail("learningAccountLinked")
        : learnerAccess.pendingInvite
          ? translateDetail("learningInvitePending")
          : translateDetail("learningAccountNone");

  const membershipsEnabled = hasPermission(
    user.permissions,
    PERMISSIONS.MEMBERSHIPS_VIEW,
  );
  const enrollments = membershipsEnabled
    ? await listStudentEnrollments(studentId)
    : [];
  const [studentInvoices, plans, membershipsSettings, suspension] =
    membershipsEnabled
      ? await Promise.all([
          prisma.invoice.findMany({
            where: { studentId },
            orderBy: { issueDate: "desc" },
            take: 5,
            include: {
              items: { select: { quantity: true, unitPriceCents: true } },
              payments: { select: { amountCents: true } },
            },
          }),
          canManageMemberships
            ? listActivePlansForSelection()
            : Promise.resolve([]),
          getMembershipsSettings(),
          getStudentSuspension(studentId),
        ])
      : [[], [], null, null];
  const currency = membershipsSettings?.currency ?? "USD";
  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const localDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  const percent = (value: number) =>
    formatter.number(value / 100, {
      style: "percent",
      maximumFractionDigits: 0,
    });
  const suspensionState = suspension ?? {
    suspended: false,
    daysOverdue: 0,
    suspendAfterDays: 0,
  };

  const primaryLink = student.locations.find((link) => link.isPrimary);
  const otherLinks = student.locations.filter((link) => !link.isPrimary);
  const fullName = `${student.firstName} ${student.lastName}`;

  const tabs: {
    value: StudentDetailTab;
    label: string;
    count?: string;
  }[] = [
    { value: "overview", label: translateDetail("tabs.overview") },
    ...(canViewAttendance
      ? [
          {
            value: "attendance" as const,
            label: translateDetail("tabs.attendance"),
            count: String(attendanceTotal),
          },
        ]
      : []),
    ...(canViewBelts
      ? [
          {
            value: "belts" as const,
            label: translateDetail("tabs.belts"),
            count: String(beltHistory.length),
          },
        ]
      : []),
    {
      value: "agreements",
      label: translateDetail("tabs.agreements"),
      count: `${signedAgreementCount}/${agreementStatuses.length}`,
    },
    ...(canViewIncidents
      ? [
          {
            value: "incidents" as const,
            label: translateDetail("tabs.incidents"),
            count: String(incidents.length),
          },
        ]
      : []),
    { value: "notes", label: translateDetail("tabs.notes") },
  ];

  function tabHref(tab: StudentDetailTab): string {
    return tab === "overview"
      ? `/students/${studentId}`
      : `/students/${studentId}?tab=${tab}`;
  }

  function attendanceRow(row: (typeof recentAttendance)[number]) {
    return (
      <div
        key={row.sessionId}
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
      >
        <div className="flex min-w-0 flex-col">
          <span dir="auto">{row.courseName}</span>
          <span className="text-muted-foreground text-xs" dir="auto">
            {formatDay(row.date)}
            {row.startTime ? ` · ${row.startTime}` : ""} · {row.locationName}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="secondary"
            className={cn("text-xs", ATTENDANCE_STATUS_CLASSES[row.status])}
          >
            {translateDetail(`attendanceStatus.${row.status}`)}
          </Badge>
          {canViewAttendance ? (
            <Button asChild size="sm" variant="ghost">
              <Link href={`/sessions/${row.sessionId}`}>
                <ExternalLink aria-hidden="true" className="size-4" />
                {translateDetail("viewSheet")}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateDetail("studentsCrumb"), href: "/students" },
          { label: fullName },
        ]}
      />
      {query.created ? (
        <FlashToast variant="success" message={translateDetail("created")} />
      ) : null}
      {query.updated ? (
        <FlashToast variant="success" message={translateDetail("updated")} />
      ) : null}

      <PageHeader
        icon={UserRound}
        title={fullName}
        actions={
          <>
            {canEdit ? (
              <PortalLinkButton studentId={student.id} studentName={fullName} />
            ) : null}
            {canInviteToLearning ? (
              <LearnerInviteButton studentId={student.id} />
            ) : null}
            <Button asChild variant="outline">
              <a href={`/api/students/${student.id}/report-card`} download>
                <FileDown aria-hidden="true" className="size-4" />
                {translateDetail("reportCard")}
              </a>
            </Button>
            {canEdit ? (
              <Button asChild>
                <Link href={`/students/${student.id}/edit`}>
                  <Pencil aria-hidden="true" className="size-4" />
                  {translateDetail("edit")}
                </Link>
              </Button>
            ) : null}
            {canDelete ? (
              <form
                id={`delete-student-${student.id}`}
                action={deleteStudentAction}
              >
                <input type="hidden" name="studentId" value={student.id} />
                <ConfirmDialog
                  title={translateDetail("deleteTitle")}
                  description={translateDetail("deleteDescription", {
                    name: fullName,
                  })}
                  confirmLabel={translateDetail("deleteConfirm")}
                  formId={`delete-student-${student.id}`}
                >
                  <Button type="button" variant="destructive">
                    <Trash2 aria-hidden="true" className="size-4" />
                    {translateDetail("delete")}
                  </Button>
                </ConfirmDialog>
              </form>
            ) : null}
          </>
        }
        meta={
          <div className="flex flex-wrap items-center gap-2">
            {student.photoKey ? (
              <img
                src={`/api/students/${student.id}/photo?v=${student.photoKey}`}
                alt={fullName}
                className="size-8 rounded-full border object-cover"
              />
            ) : (
              <span
                className="bg-muted text-muted-foreground grid size-8 place-items-center rounded-full border text-xs font-medium"
                aria-hidden="true"
              >
                {student.firstName.charAt(0)}
                {student.lastName.charAt(0)}
              </span>
            )}
            <Badge
              variant="secondary"
              className={cn("text-xs", STUDENT_STATUS_CLASSES[student.status])}
            >
              {translate(`status.${student.status}`)}
            </Badge>
            {studentAge !== null && studentIsAdult !== null ? (
              <Badge variant="outline" className="tabular-nums">
                {translateDetail(studentIsAdult ? "ageAdult" : "ageJunior", {
                  age: studentAge,
                })}
              </Badge>
            ) : null}
            {primaryLink ? (
              <Badge variant="outline">{primaryLink.location.name}</Badge>
            ) : (
              <span className="text-muted-foreground text-xs">
                {translateDetail("noLocation")}
              </span>
            )}
            {student.disciplines.map((link) => (
              <Badge key={link.disciplineId} variant="outline">
                {link.discipline.name}
              </Badge>
            ))}
            <span className="text-muted-foreground text-xs">
              {translateDetail("joined", {
                date: localDay(student.joinedAt),
              })}
            </span>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {medicalAlertItems.length > 0 ? (
            <InfoCallout
              tone="warning"
              title={translateDetail("medicalAlertTitle")}
            >
              <p className="flex flex-wrap gap-x-3 gap-y-1">
                {medicalAlertItems.map((item) => (
                  <span key={item.label}>
                    <span className="font-medium">{item.label}:</span>{" "}
                    <span dir="auto">{item.value}</span>
                  </span>
                ))}
              </p>
              <p className="mt-1 text-xs">
                {translateDetail("medicalAlertNote")}
              </p>
            </InfoCallout>
          ) : null}
          {agreementsOutstanding > 0 ? (
            <InfoCallout
              tone="warning"
              title={translateDetail("agreementsAlertTitle")}
            >
              <span>
                {translateDetail("agreementsAlertSummary", {
                  unsigned: unsignedAgreementCount,
                  reSign: reSignAgreementCount,
                })}
              </span>{" "}
              <Link
                href={tabHref("agreements")}
                className="font-medium underline underline-offset-2"
              >
                {translateDetail("agreementsAlertLink")}
              </Link>
            </InfoCallout>
          ) : null}

          <nav
            aria-label={translateDetail("tabs.aria")}
            className="border-border flex flex-wrap items-center gap-1 border-b"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.value;
              return (
                <Link
                  key={tab.value}
                  href={tabHref(tab.value)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "focus-visible:ring-ring/50 inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2",
                    active
                      ? "border-primary text-foreground"
                      : "text-muted-foreground hover:text-foreground border-transparent",
                  )}
                >
                  {tab.label}
                  {tab.count !== undefined ? (
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-xs tabular-nums",
                        active
                          ? "bg-primary/10 text-foreground"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {tab.count}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>

          {activeTab === "overview" ? (
            <>
              <SectionCard
                title={translateDetail("profile")}
                description={translate("form.editDescription")}
                actions={
                  canEdit ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/students/${student.id}/edit`}>
                        <Pencil aria-hidden="true" className="size-4" />
                        {translateDetail("edit")}
                      </Link>
                    </Button>
                  ) : undefined
                }
              >
                <div className="flex flex-col gap-2">
                  <DetailRow
                    label={translateDetail("email")}
                    value={student.email}
                  />
                  <DetailRow
                    label={translateDetail("phone")}
                    value={student.phone}
                  />
                  <DetailRow
                    label={translateDetail("address")}
                    value={
                      [
                        student.addressLine,
                        student.city,
                        student.state,
                        student.postcode,
                        student.country
                          ? countryName(student.country, locale)
                          : "",
                      ]
                        .filter((part) => part && part.length > 0)
                        .join(", ") || null
                    }
                  />
                  <DetailRow
                    label={translateDetail("dateOfBirth")}
                    value={
                      student.dateOfBirth
                        ? formatter.dateTime(student.dateOfBirth, {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            timeZone: "UTC",
                          })
                        : null
                    }
                  />
                  <div className="mt-2" />
                  <DetailRow
                    label={translateDetail("guardian")}
                    value={
                      student.guardianName
                        ? [
                            student.guardianRelationship,
                            student.guardianName,
                            student.guardianPhone ??
                              student.guardianEmail ??
                              "",
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : null
                    }
                  />
                  <DetailRow
                    label={translateDetail("emergency")}
                    value={
                      student.emergencyContactName
                        ? [
                            student.emergencyContactName,
                            student.emergencyContactPhone ?? "",
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : null
                    }
                  />
                </div>
              </SectionCard>

              {canViewAttendance ? (
                <SectionCard
                  title={translateDetail("recentAttendanceTitle")}
                  description={translateDetail("recentAttendanceDescription")}
                  actions={
                    recentAttendance.length > 0 ? (
                      <Button asChild size="sm" variant="ghost">
                        <Link href={tabHref("attendance")}>
                          {translateDetail("viewAllAttendance")}
                        </Link>
                      </Button>
                    ) : undefined
                  }
                >
                  {recentAttendance.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {translateDetail("noAttendance")}
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {recentAttendance
                        .slice(0, 5)
                        .map((row) => attendanceRow(row))}
                    </div>
                  )}
                </SectionCard>
              ) : null}
            </>
          ) : null}

          {activeTab === "attendance" && canViewAttendance ? (
            <SectionCard
              title={translateDetail("attendanceTitle")}
              description={translateDetail("attendanceDescription", {
                count: recentAttendance.length,
              })}
              actions={
                canMarkAttendance ? (
                  <PastAttendanceSheet
                    studentId={student.id}
                    studentName={fullName}
                    courses={backfillCourses.map((course) => ({
                      id: course.id,
                      name: course.name,
                      locationName: course.locationName,
                      isActive: course.isActive,
                    }))}
                    canMark={canMarkAttendance}
                  />
                ) : undefined
              }
            >
              <div className="flex flex-col gap-4">
                {attendanceRate !== null ? (
                  <div className="flex items-center gap-4 rounded-md border p-3">
                    <ScoreRing
                      score={attendanceRate / 100}
                      ariaLabel={translateDetail("attendanceRate", {
                        rate: percent(attendanceRate),
                      })}
                    />
                    <span className="text-sm font-medium tabular-nums">
                      {translateDetail("attendanceRateLabel")}
                    </span>
                  </div>
                ) : null}
                {recentAttendance.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    {translateDetail("noAttendance")}
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {recentAttendance.map((row) => attendanceRow(row))}
                  </div>
                )}
              </div>
            </SectionCard>
          ) : null}

          {activeTab === "belts" && canViewBelts ? (
            <SectionCard
              title={translateDetail("beltTitle")}
              description={translateDetail("beltDescription")}
            >
              {beltHistory.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translateDetail("noBelts")}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {beltHistory.map((record) => (
                    <div
                      key={record.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="border-border h-3 w-6 shrink-0 rounded-full border"
                          style={{ backgroundColor: record.colorHex }}
                        />
                        <span className="text-sm font-medium" dir="auto">
                          {record.beltName}
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {record.beltRangeEntry?.discipline.name ??
                            translateDetail("disciplineRemoved")}{" "}
                          · {formatDay(record.awardedAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {record.notes ? (
                          <span
                            className="text-muted-foreground max-w-64 truncate text-xs"
                            dir="auto"
                          >
                            {record.notes}
                          </span>
                        ) : null}
                        {canDeleteBelts ? (
                          <form
                            id={`delete-promotion-${record.id}`}
                            action={deletePromotionAction}
                          >
                            <input
                              type="hidden"
                              name="promotionId"
                              value={record.id}
                            />
                            <ConfirmDialog
                              title={translateDetail("deletePromotionTitle")}
                              description={translateDetail(
                                "deletePromotionDescription",
                                {
                                  belt: record.beltName,
                                  date: formatDay(record.awardedAt),
                                  name: fullName,
                                },
                              )}
                              confirmLabel={translateDetail("delete")}
                              formId={`delete-promotion-${record.id}`}
                            >
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-destructive-text"
                              >
                                <Trash2 aria-hidden="true" className="size-4" />
                                {translateDetail("delete")}
                              </Button>
                            </ConfirmDialog>
                          </form>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          ) : null}

          {activeTab === "agreements" ? (
            <SectionCard
              title={translateDetail("agreementsTitle")}
              description={translateDetail("agreementsDescription")}
            >
              {agreementStatuses.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translateDetail("noAgreements")}
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {agreementStatuses.map((status) => (
                    <div
                      key={status.documentId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium" dir="auto">
                            {status.title}
                          </span>
                          <Badge variant="outline">
                            {translateDetail("version", {
                              version: status.activeVersion,
                            })}
                          </Badge>
                          {status.signed ? (
                            <Badge
                              variant="secondary"
                              className="bg-success/10 text-success-text"
                            >
                              {translateDetail("signed", {
                                date: localDay(status.signedAt!),
                              })}
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="bg-destructive/10 text-destructive-text"
                            >
                              {translateDetail("notSigned")}
                            </Badge>
                          )}
                          {status.reSignRequired ? (
                            <Badge
                              variant="secondary"
                              className="bg-warning/10 text-warning-text"
                            >
                              {translateDetail("reSign")}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-muted-foreground mt-1 text-xs">
                          {status.signed
                            ? translateDetail(
                                status.method === "PORTAL"
                                  ? "signedByPortal"
                                  : "signedByStaff",
                                { name: status.signedByName ?? "" },
                              )
                            : translateDetail("awaiting")}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button asChild variant="outline" size="sm">
                          <a
                            href={`/api/agreements/${status.documentId}/pdf?studentId=${student.id}`}
                            download
                          >
                            <FileDown aria-hidden="true" className="size-4" />
                            {translateDetail("printForm")}
                          </a>
                        </Button>
                        {canEdit ? (
                          <RecordSignatureSheet
                            studentId={student.id}
                            documentId={status.documentId}
                            documentLabel={status.title}
                            activeVersion={status.activeVersion}
                          />
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          ) : null}

          {activeTab === "incidents" && canViewIncidents ? (
            <SectionCard
              title={translateDetail("incidentsTitle")}
              description={translateDetail("incidentsDescription")}
            >
              <div className="flex flex-col gap-3">
                {incidents.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    {translateDetail("noIncidents")}
                  </p>
                ) : (
                  incidents.map((incident) => (
                    <Link
                      key={incident.id}
                      href={`/incidents/${incident.id}`}
                      className="hover:bg-accent focus-visible:ring-ring/50 flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm outline-none focus-visible:ring-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium" dir="auto">
                          {incident.title}
                        </span>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-xs",
                            incidentSeverityTintClass(incident.severity),
                          )}
                        >
                          {translateDetail(`severity.${incident.severity}`)}
                        </Badge>
                        {incident.status === "CLOSED" ? (
                          <Badge
                            variant="secondary"
                            className="bg-muted text-muted-foreground"
                          >
                            {translateDetail("closed")}
                          </Badge>
                        ) : null}
                      </div>
                      <span className="text-muted-foreground text-xs">
                        {formatDay(incident.occurredAt)}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            </SectionCard>
          ) : null}

          {activeTab === "notes" ? (
            <SectionCard title={translateDetail("notesTitle")}>
              {student.notes ? (
                <p className="text-sm whitespace-pre-wrap" dir="auto">
                  {student.notes}
                </p>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {translateDetail("noNotes")}
                </p>
              )}
            </SectionCard>
          ) : null}

          {activeTab === "notes" && canEdit ? (
            <StudentAttachments
              studentId={student.id}
              attachments={attachments.map((attachment) => ({
                id: attachment.id,
                displayName: attachment.displayName ?? attachment.fileName,
                fileName: attachment.fileName,
                sizeBytes: attachment.sizeBytes,
                createdAt: attachment.createdAt,
              }))}
            />
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          {membershipsEnabled ? (
            <SectionCard
              title={translateDetail("membershipsTitle")}
              description={
                <>
                  {translateDetail("membershipsDescription")}{" "}
                  {suspensionState.suspended ? (
                    <span className="text-destructive-text font-medium">
                      {translateDetail("suspended", {
                        days: suspensionState.daysOverdue,
                        limit: suspensionState.suspendAfterDays,
                      })}
                    </span>
                  ) : null}
                </>
              }
              actions={
                canManageMemberships && plans.length > 0 ? (
                  <EnrollStudentSheet
                    studentId={student.id}
                    plans={plans}
                    currency={currency}
                    invoiceDueDays={membershipsSettings?.invoiceDueDays ?? 14}
                    taxRatePercent={membershipsSettings?.taxRatePercent ?? 0}
                    overdueDays={suspensionState.daysOverdue}
                    suspended={suspensionState.suspended}
                    suspendAfterDays={suspensionState.suspendAfterDays}
                  />
                ) : undefined
              }
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  {enrollments.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {translateDetail("noEnrollments")}
                    </p>
                  ) : (
                    enrollments.map((enrollment) => (
                      <div
                        key={enrollment.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
                      >
                        <div className="flex flex-col">
                          <span className="font-medium" dir="auto">
                            {enrollment.plan.name}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {enrollment.status === "ACTIVE"
                              ? `${translateDetail("since", {
                                  date: formatDay(enrollment.startDate),
                                })}${
                                  enrollment.nextInvoiceDate
                                    ? ` · ${translateDetail("nextInvoice", {
                                        date: formatDay(
                                          enrollment.nextInvoiceDate,
                                        ),
                                      })}`
                                    : ""
                                }`
                              : enrollment.status === "PAUSED"
                                ? `${translateDetail("onHoldSince", {
                                    date: localDay(
                                      enrollment.pausedAt ??
                                        enrollment.startDate,
                                    ),
                                  })}${enrollment.resumeAt ? ` · ${translateDetail("resumes", { date: formatDay(enrollment.resumeAt) })}` : ""}${enrollment.pauseReason ? ` · ${enrollment.pauseReason}` : ""}`
                                : translateDetail("endedOn", {
                                    date: enrollment.endDate
                                      ? formatDay(enrollment.endDate)
                                      : "",
                                  })}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {enrollment.status === "ACTIVE" &&
                          enrollment.plan.chargeOnlyWithAttendance ? (
                            <Badge
                              variant="outline"
                              className="text-xs"
                              title={translateDetail("onlyIfTrainedTitle")}
                            >
                              {translateDetail("onlyIfTrained")}
                            </Badge>
                          ) : null}
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-xs",
                              ENROLLMENT_STATUS_CLASSES[enrollment.status],
                            )}
                          >
                            {enrollment.status === "ACTIVE"
                              ? translateDetail("active")
                              : enrollment.status === "PAUSED"
                                ? translateDetail("onHold")
                                : translateDetail("ended")}
                          </Badge>
                          {canManageMemberships &&
                          enrollment.status === "ACTIVE" ? (
                            <PauseEnrollmentSheet
                              enrollmentId={enrollment.id}
                              studentId={student.id}
                              planName={enrollment.plan.name}
                            />
                          ) : null}
                          {canManageMemberships &&
                          enrollment.status === "PAUSED" ? (
                            <form action={resumeEnrollmentAction}>
                              <input
                                type="hidden"
                                name="enrollmentId"
                                value={enrollment.id}
                              />
                              <input
                                type="hidden"
                                name="studentId"
                                value={student.id}
                              />
                              <Button type="submit" size="sm" variant="ghost">
                                <RotateCcw
                                  aria-hidden="true"
                                  className="size-4"
                                />
                                {translateDetail("resume")}
                              </Button>
                            </form>
                          ) : null}
                          {canManageMemberships &&
                          enrollment.status !== "ENDED" ? (
                            <form
                              id={`end-enrollment-${enrollment.id}`}
                              action={endEnrollmentAction}
                            >
                              <input
                                type="hidden"
                                name="enrollmentId"
                                value={enrollment.id}
                              />
                              <ConfirmDialog
                                title={translateDetail("endTitle")}
                                description={translateDetail("endDescription", {
                                  plan: enrollment.plan.name,
                                })}
                                confirmLabel={translateDetail("endConfirm")}
                                formId={`end-enrollment-${enrollment.id}`}
                              >
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive-text"
                                >
                                  <CircleStop
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                  {translateDetail("end")}
                                </Button>
                              </ConfirmDialog>
                            </form>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {studentInvoices.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-muted-foreground text-xs font-medium">
                      {translateDetail("recentInvoices")}
                    </p>
                    {studentInvoices.map((invoice) => {
                      const totalCents = invoice.items.reduce(
                        (sum, item) =>
                          sum + item.unitPriceCents * item.quantity,
                        0,
                      );
                      const paidCents = invoice.payments.reduce(
                        (sum, payment) => sum + payment.amountCents,
                        0,
                      );
                      return (
                        <Link
                          key={invoice.id}
                          href={`/memberships/invoices/${invoice.id}`}
                          className="hover:bg-accent/40 focus-visible:ring-ring/50 flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm outline-none focus-visible:ring-2"
                        >
                          <span className="font-mono text-xs">
                            #{invoice.number}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {translateDetail("issued", {
                              date: formatDay(invoice.issueDate),
                            })}
                          </span>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-xs",
                              INVOICE_STATUS_CLASSES[invoice.status],
                            )}
                          >
                            {translateInvoices(`status.${invoice.status}`)}
                          </Badge>
                          <span className="text-end">
                            {money(totalCents - paidCents)}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </SectionCard>
          ) : null}

          {canViewBelts && beltProgress.length > 0 ? (
            <SectionCard
              title={translateDetail("beltProgressTitle")}
              description={translateDetail("beltProgressDescription")}
            >
              <div className="flex flex-col gap-3">
                {beltProgress.map((item) => {
                  const required = item.requiredTrainings;
                  const percent =
                    required !== null && required > 0
                      ? Math.min(100, (item.trainingsTotal / required) * 100)
                      : 100;
                  return (
                    <div
                      key={item.disciplineId}
                      className="flex flex-col gap-1.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium" dir="auto">
                          {item.disciplineName}
                        </span>
                        <span
                          className="text-muted-foreground text-xs"
                          dir="auto"
                        >
                          {item.nextBeltName
                            ? translateDetail("beltCurrentToNext", {
                                current:
                                  item.currentBeltName ??
                                  translateDetail("unranked"),
                                next: item.nextBeltName,
                              })
                            : (item.currentBeltName ??
                              translateDetail("unranked"))}
                        </span>
                      </div>
                      {item.nextBeltName && required !== null ? (
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <ProgressBar
                              value={percent}
                              tone={item.isEligible ? "success" : "accent"}
                              label={translateDetail("beltProgressCount", {
                                current: item.trainingsTotal,
                                required,
                              })}
                            />
                          </div>
                          <span className="text-muted-foreground text-xs tabular-nums">
                            {translateDetail("beltProgressCount", {
                              current: item.trainingsTotal,
                              required,
                            })}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          {translateDetail("beltProgressMax")}
                        </span>
                      )}
                      {item.isEligible ? (
                        <span className="text-success-text text-xs font-medium">
                          {translateDetail("beltProgressEligible")}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          ) : null}

          <SectionCard
            title={translateDetail("householdPortalTitle")}
            description={translateDetail("householdDescription")}
          >
            <div className="flex flex-col gap-2 text-sm">
              {household ? (
                <>
                  <span className="font-medium" dir="auto">
                    {household.name}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {[
                      household.contactName,
                      household.contactEmail,
                      household.contactPhone,
                    ]
                      .filter(Boolean)
                      .join(" · ") || translateDetail("noContact")}
                  </span>
                  {household.students.filter(
                    (member) => member.id !== student.id,
                  ).length > 0 ? (
                    <span className="text-muted-foreground text-xs">
                      {translateDetail("siblings", {
                        names: household.students
                          .filter((member) => member.id !== student.id)
                          .map(
                            (member) =>
                              `${member.firstName} ${member.lastName}`,
                          )
                          .join(", "),
                      })}
                    </span>
                  ) : null}
                  <UiLink href="/students/households" className="text-xs">
                    {translateDetail("manageHouseholds")}
                  </UiLink>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {translateDetail("notInHousehold")}{" "}
                  <UiLink href="/students/households">
                    {translateDetail("manageHouseholdsShort")}
                  </UiLink>
                </p>
              )}
              <dl className="border-border mt-1 flex flex-col gap-1 border-t pt-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {translateDetail("portalAccessLabel")}
                  </dt>
                  <dd className="text-end">
                    {latestPortalLink
                      ? translateDetail(
                          portalLinkActive
                            ? "portalLinkActive"
                            : "portalLinkExpired",
                          { date: localDay(latestPortalLink.expiresAt) },
                        )
                      : translateDetail("portalNotSent")}
                  </dd>
                </div>
                {learningAccountSummary !== null ? (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">
                      {translateDetail("learningAccountLabel")}
                    </dt>
                    <dd className="text-end">{learningAccountSummary}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </SectionCard>

          {learnerAccess ? (
            <LearnerAccessCard
              access={learnerAccess}
              canManage={canManageLearning}
              canInvite={canInviteToLearning}
            />
          ) : null}

          <SectionCard
            title={translateDetail("locationsTitle")}
            description={translateDetail("locationsDescription")}
          >
            <div className="flex flex-wrap gap-2">
              {primaryLink ? (
                <Badge>
                  {translateDetail("home", {
                    location: primaryLink.location.name,
                  })}
                </Badge>
              ) : null}
              {otherLinks.map((link) => (
                <Badge key={link.locationId} variant="outline">
                  {link.location.name}
                </Badge>
              ))}
              {student.locations.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translateDetail("noLocations")}
                </p>
              ) : null}
            </div>
          </SectionCard>

          {canViewMedical ? (
            <SectionCard
              title={translateDetail("medicalTitle")}
              description={translateDetail("medicalDescription")}
            >
              <div className="flex flex-col gap-2 text-sm">
                <DetailRow
                  label={translateDetail("medications")}
                  value={student.medicalMedications}
                />
                <DetailRow
                  label={translateDetail("conditions")}
                  value={student.medicalConditions}
                />
                <DetailRow
                  label={translateDetail("injuries")}
                  value={student.medicalInjuries}
                />
              </div>
            </SectionCard>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

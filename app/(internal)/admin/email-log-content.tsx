import { redirect } from "next/navigation";

import { getEmailLogStatusCounts, listEmailLogs } from "@/lib/db/email-log";
import {
  buildPageHref,
  getTotalPages,
  parsePageParam,
  parsePageSizeParam,
} from "@/lib/query-params";

import { EmailLogForm } from "./email-log-form";

// Streams the email log separately so the query never blocks the page shell.
// Lives outside page.tsx so the page can stay a thin permission-gated shell.
export async function EmailLogContent({
  query,
  canRetry,
}: {
  query: Record<string, string | undefined>;
  canRetry: boolean;
}) {
  const page = parsePageParam(query.emailLogPage);
  const pageSize = parsePageSizeParam(query.emailLogPageSize, 10);
  const status =
    query.emailStatus === "SENT" || query.emailStatus === "FAILED"
      ? query.emailStatus
      : undefined;
  const baseFilters = {
    type: query.emailType,
    recipient: query.emailRecipient,
    fromDate: query.emailFrom,
    toDate: query.emailTo,
  };
  const [result, counts] = await Promise.all([
    listEmailLogs({ ...baseFilters, status }, page, pageSize),
    getEmailLogStatusCounts(baseFilters),
  ]);
  const totalPages = getTotalPages(result.total, pageSize);
  if (page > totalPages) {
    redirect(
      buildPageHref("/admin/email-log", query, totalPages, "emailLogPage"),
    );
  }

  return (
    <EmailLogForm
      result={result}
      counts={counts}
      filters={{
        emailStatus: status ?? "",
        emailType: query.emailType ?? "",
        emailRecipient: query.emailRecipient ?? "",
        emailFrom: query.emailFrom ?? "",
        emailTo: query.emailTo ?? "",
      }}
      page={page}
      pageSize={pageSize}
      canRetry={canRetry}
    />
  );
}

import { listEmailLogs } from "@/lib/db/email-log";
import { parsePageParam, parsePageSizeParam } from "@/lib/query-params";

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

  const result = await listEmailLogs(
    {
      status: query.emailStatus,
      type: query.emailType,
      recipient: query.emailRecipient,
      fromDate: query.emailFrom,
      toDate: query.emailTo,
    },
    page,
    pageSize,
  );

  return (
    <EmailLogForm
      result={result}
      filters={{
        emailStatus: query.emailStatus ?? "",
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

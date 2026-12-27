export const MAX_CAMPAIGN_ATTEMPTS = 3;
export const CAMPAIGN_CLAIM_STALE_MS = 10 * 60_000;

export type CampaignRecipient = { studentId: string; email: string };

export type CampaignLogRow = {
  assessmentId: string | null;
  status: string;
  sentAt: Date;
};

export type CampaignRecipientProgress = {
  email: string;
  sent: boolean;
  failedAttempts: number;
  inFlight: boolean;
  terminal: boolean;
  retryable: boolean;
};

export type CampaignProgress = {
  byEmail: Map<string, CampaignRecipientProgress>;
  sentCount: number;
  failedCount: number;
  terminalCount: number;
  pendingCount: number;
  inFlightCount: number;
  done: boolean;
};

// Pure progress evaluation for a campaign snapshot: SENT is terminal; FAILED
// attempts are retried on later ticks up to maxAttempts; a fresh SENDING row
// is an in-flight claim held by another tick, while a stale SENDING row is
// treated as a failed attempt so a crashed worker does not wedge the campaign.
export function evaluateCampaignRecipients(input: {
  campaignId: string;
  recipients: readonly CampaignRecipient[];
  logs: readonly CampaignLogRow[];
  now?: Date;
  maxAttempts?: number;
  staleMs?: number;
}): CampaignProgress {
  const now = input.now ?? new Date();
  const maxAttempts = input.maxAttempts ?? MAX_CAMPAIGN_ATTEMPTS;
  const staleBefore =
    now.getTime() - (input.staleMs ?? CAMPAIGN_CLAIM_STALE_MS);
  const prefix = `campaign:${input.campaignId}:`;
  const logsByAssessmentId = new Map<string, CampaignLogRow[]>();
  for (const log of input.logs) {
    if (!log.assessmentId || !log.assessmentId.startsWith(prefix)) continue;
    const existing = logsByAssessmentId.get(log.assessmentId) ?? [];
    existing.push(log);
    logsByAssessmentId.set(log.assessmentId, existing);
  }

  const byEmail = new Map<string, CampaignRecipientProgress>();
  let sentCount = 0;
  let failedCount = 0;
  let terminalCount = 0;
  let inFlightCount = 0;

  for (const recipient of input.recipients) {
    const assessmentId = `${prefix}${recipient.email}`;
    const logs = logsByAssessmentId.get(assessmentId) ?? [];
    const sent = logs.some((log) => log.status === "SENT");
    const inFlight = logs.some(
      (log) => log.status === "SENDING" && log.sentAt.getTime() > staleBefore,
    );
    const failedAttempts = logs.filter(
      (log) =>
        log.status === "FAILED" ||
        (log.status === "SENDING" && log.sentAt.getTime() <= staleBefore),
    ).length;
    const terminal = sent || (!inFlight && failedAttempts >= maxAttempts);
    const retryable = !sent && !inFlight && failedAttempts < maxAttempts;

    if (sent) sentCount += 1;
    if (!sent && failedAttempts > 0) failedCount += 1;
    if (terminal) terminalCount += 1;
    if (!terminal && inFlight) inFlightCount += 1;

    byEmail.set(recipient.email, {
      email: recipient.email,
      sent,
      failedAttempts,
      inFlight,
      terminal,
      retryable,
    });
  }

  const pendingCount = Math.max(
    0,
    input.recipients.length - terminalCount - inFlightCount,
  );
  return {
    byEmail,
    sentCount,
    failedCount,
    terminalCount,
    pendingCount,
    inFlightCount,
    done: terminalCount >= input.recipients.length,
  };
}

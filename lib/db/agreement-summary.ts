export type DocumentSignatureSummary = {
  total: number;
  current: number;
  stale: number;
};

export function summarizeDocumentSignatures(
  currentVersion: number,
  signedVersions: readonly number[],
): DocumentSignatureSummary {
  let current = 0;
  let stale = 0;
  for (const signedVersion of signedVersions) {
    if (signedVersion === currentVersion) {
      current += 1;
    } else {
      stale += 1;
    }
  }
  return { total: current + stale, current, stale };
}

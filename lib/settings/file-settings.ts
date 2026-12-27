export function parseExtensionList(value: string): string[] {
  return value
    .split(",")
    .map((entry) => entry.trim().toLowerCase().replace(/^\./, ""))
    .filter((entry) => entry.length > 0);
}

export function formatExtensionList(extensions: readonly string[]): string {
  return extensions.join(", ");
}

export type ResolvedUploadLimits = {
  maxUploadBytes: number;
  allowedExtensions: Set<string>;
};

export function resolveUploadLimits(settings: {
  maxUploadMb: number;
  allowedExtensions: readonly string[];
}): ResolvedUploadLimits {
  return {
    maxUploadBytes: settings.maxUploadMb * 1024 * 1024,
    allowedExtensions: new Set(
      settings.allowedExtensions.map((extension) => extension.toLowerCase()),
    ),
  };
}

export function isAllowedUploadExtension(
  extension: string,
  limits: ResolvedUploadLimits,
): boolean {
  return limits.allowedExtensions.has(extension.toLowerCase());
}

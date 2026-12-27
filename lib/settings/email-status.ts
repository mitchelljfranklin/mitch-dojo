export function normalizeSmtpHost(host: string): string {
  return host.trim();
}

export function isSmtpConfigured(host: string): boolean {
  return normalizeSmtpHost(host).length > 0;
}

export function isSmtpConfigured(host: string): boolean {
  return host.trim().length > 0;
}

export function smtpStatus(host: string): "configured" | "notConfigured" {
  return isSmtpConfigured(host) ? "configured" : "notConfigured";
}

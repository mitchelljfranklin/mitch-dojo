export const MAX_CSP_REPORT_BYTES = 16 * 1024;
export const MAX_CSP_LOG_FIELD_LENGTH = 512;

export function buildContentSecurityPolicy(
  nonce: string,
  isDevelopment: boolean,
): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    ...(isDevelopment ? ["'unsafe-eval'"] : []),
  ].join(" ");

  const directives = [
    `default-src 'self'`,
    `script-src ${scriptSrc}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self' data:`,
    `connect-src 'self'`,
    // Unlisted YouTube embeds only; no other third-party frame is allowed.
    `frame-src https://www.youtube-nocookie.com`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ];

  if (!isDevelopment) {
    directives.push(`report-uri /api/csp-report`);
  }

  return directives.join("; ");
}

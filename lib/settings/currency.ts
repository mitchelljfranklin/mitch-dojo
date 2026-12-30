export const DEFAULT_CURRENCY_CODE = "USD";
export const CURRENCY_CODE_PATTERN = /^[A-Za-z]{3}$/;

export function normalizeCurrencyCode(value: string): string {
  const code = value.trim().toUpperCase();
  return CURRENCY_CODE_PATTERN.test(code) ? code : DEFAULT_CURRENCY_CODE;
}

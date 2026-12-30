// Radix Select cannot use an empty string as an item value, so the "all"
// option is displayed with a sentinel while the submitted form field stays "".
export const AUTO_SUBMIT_EMPTY_OPTION_VALUE = "__all__";

export function getAutoSubmitDisplayValue(
  defaultValue: string,
  hasEmptyOption: boolean,
): string {
  if (hasEmptyOption && defaultValue === "") {
    return AUTO_SUBMIT_EMPTY_OPTION_VALUE;
  }
  return defaultValue;
}

export function getAutoSubmitSubmittedValue(value: string): string {
  return value === AUTO_SUBMIT_EMPTY_OPTION_VALUE ? "" : value;
}

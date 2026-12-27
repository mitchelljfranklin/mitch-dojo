import { z } from "zod";

const emailSchema = z.email();

export function parseRecipients(value: string): string[] {
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function isValidRecipient(address: string): boolean {
  return emailSchema.safeParse(address).success;
}

export function getInvalidRecipients(value: string): string[] {
  return parseRecipients(value).filter((address) => !isValidRecipient(address));
}

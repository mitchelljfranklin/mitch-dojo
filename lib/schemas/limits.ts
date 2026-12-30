// Shared upper bounds for untrusted text inputs. Lower bounds and required
// fields stay with each domain schema; these caps keep free text, credentials
// and identifiers within reasonable storage and request-size limits.

export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MAX_LENGTH = 200;
export const NAME_MAX_LENGTH = 120;
export const PHONE_MAX_LENGTH = 40;
export const NOTES_MAX_LENGTH = 4000;
export const TITLE_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 20_000;
export const FILE_NAME_MAX_LENGTH = 200;
export const ID_MAX_LENGTH = 64;

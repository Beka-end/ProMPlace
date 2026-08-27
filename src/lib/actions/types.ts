export interface ActionState {
  ok: boolean;
  /** Message shown to the user; empty for the initial (untouched) state. */
  message?: string;
  /** Per-field validation messages keyed by the form field name. */
  fieldErrors?: Record<string, string>;
  /** Extra payload some actions return (e.g. the reasons a message was blocked). */
  data?: Record<string, unknown>;
}

export const IDLE: ActionState = { ok: false };

export function failure(message: string, fieldErrors?: Record<string, string>): ActionState {
  return { ok: false, message, fieldErrors };
}

export function success(message?: string, data?: Record<string, unknown>): ActionState {
  return { ok: true, message, data };
}

/**
 * Turns a PostgreSQL error raised by one of the RPC guards into a sentence a
 * person can act on.  The database raises stable, greppable codes on purpose.
 */
export function humanizeDbError(error: { message?: string } | null | undefined): string {
  const raw = error?.message ?? "Something went wrong. Please try again.";
  const map: Array<[RegExp, string]> = [
    [/AUTH_REQUIRED/, "Please sign in first."],
    [/USER_BLOCKED/, "Your account is blocked. Contact support for details."],
    [/DEVELOPER_ONLY/, "Only developer accounts can do this."],
    [/CLIENT_ONLY/, "Only the client can do this."],
    [/ADMIN_ONLY/, "Administrators only."],
    [/FORBIDDEN/, "You do not have access to this."],
    [/PROJECT_NOT_OPEN/, "This project is no longer accepting proposals."],
    [/PROPOSAL_NOT_PENDING/, "This proposal has already been handled."],
    [/PROJECT_NOT_COMPLETED/, "You can leave a review once the project is completed."],
    [/OWN_PROJECT/, "You cannot send a proposal to your own project."],
    [/INVALID_TRANSITION/, "That status change is not allowed from the current status."],
    [/PROPOSAL_BLOCKED/, "Your cover letter contains contact or payment details. Remove them and try again."],
    [/MESSAGE_BLOCKED/, "This message contains contact or payment details and was not sent."],
    [/PROTECTED_COLUMN/, "That field cannot be changed."],
    [/duplicate key|unique constraint/i, "You have already done this."],
    [/row-level security/i, "You do not have permission to do this."],
    [/NOT_FOUND|no_data_found/i, "We could not find that record."],
  ];
  for (const [pattern, text] of map) if (pattern.test(raw)) return text;
  return raw.split("\n")[0] ?? "Something went wrong.";
}

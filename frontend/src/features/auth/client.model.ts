import { toUserMessage } from "@omerdlw/core/utils";
import { sanitizeNextPath } from "@guffin/shared/features/auth/model";
import { SITE } from "@guffin/shared/lib/site";

export type SignOutScope = "local" | "others";

const AUTH_CALLBACK_PATH = "/auth/callback";

export function getAuthCallbackUrl(nextPath = "/account"): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : SITE.url;
  const callback = new URL(AUTH_CALLBACK_PATH, origin);
  callback.searchParams.set("next", sanitizeNextPath(nextPath));
  return callback.toString();
}

const EXPIRED_SESSION = "Your session has expired. Please sign in again";
const EXPIRED_LINK = "That sign-in link has expired. Please try again";
const EMAIL_TAKEN = "That email is already linked to another account";
const TOO_MANY_ATTEMPTS =
  "Too many attempts. Please wait a moment and try again";

const AUTH_ERROR_CODES: Readonly<Record<string, string>> = Object.freeze({
  otp_expired: "That code has expired or isn't valid. Request a new one",
  otp_disabled: "Email sign-in isn't available right now",
  email_address_invalid: "Enter a valid email address",
  email_address_not_authorized: "We can't send email to that address",
  EMAIL_NOT_SENT: "We couldn't send the email. Please try again",
  validation_failed: "Check your details and try again",
  over_email_send_rate_limit:
    "Too many emails sent. Please wait a few minutes and try again",
  over_request_rate_limit: TOO_MANY_ATTEMPTS,
  over_sms_send_rate_limit: TOO_MANY_ATTEMPTS,
  signup_disabled: "New sign-ups are paused right now",
  user_banned: "This account has been suspended",
  email_exists: EMAIL_TAKEN,
  user_already_exists: EMAIL_TAKEN,
  identity_already_exists: "That account is already linked to another profile",
  single_identity_not_deletable:
    "Keep at least one sign-in method connected to this account",
  manual_linking_disabled: "Connecting accounts isn't available right now",
  provider_disabled: "That sign-in method isn't available right now",
  session_expired: EXPIRED_SESSION,
  session_not_found: EXPIRED_SESSION,
  reauthentication_needed:
    "For your security, please sign in again to continue",
  reauthentication_not_valid: "That code isn't valid. Request a new one",
  flow_state_expired: EXPIRED_LINK,
  flow_state_not_found: EXPIRED_LINK,
});

const WEBAUTHN_ERRORS: Readonly<Record<string, string>> = Object.freeze({
  NotAllowedError: "Passkey request was cancelled or timed out",
  AbortError: "Passkey request was cancelled",
  InvalidStateError: "This device already has a passkey for your account",
  NotSupportedError: "This device or browser doesn't support passkeys",
  SecurityError: "Passkeys can't be used on this site",
});

export function getAuthErrorMessage(error: unknown, fallback?: string): string {
  const name = (error as { name?: string } | null)?.name;
  if (name && WEBAUTHN_ERRORS[name]) return WEBAUTHN_ERRORS[name];
  return toUserMessage(error, { codes: AUTH_ERROR_CODES, fallback });
}

export const AUTH_EVENTS = Object.freeze({
  SETUP_REQUIRED: "auth:setup-required",
} as const);

declare module "@omerdlw/core/events" {
  interface FrameworkEventMap {
    [AUTH_EVENTS.SETUP_REQUIRED]: undefined;
  }
}

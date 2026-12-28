const messages: Record<string, string> = {
  AUTH_REJECTED: 'Email or password is incorrect. Use Forgot password to choose a new password if you cannot sign in.',
  AUTH_EMAIL_NOT_CONFIRMED:
    "Please verify your email using the link sent after registration. Check your inbox and spam folder. If you need another link, resubmit registration with the same email and original password.",
  BUSINESS_ADDRESS_NOT_FOUND:'This business address is not registered.',
  BUSINESS_ADDRESS_ACCESS_DENIED:'Your account does not have access to this business.',
  INVALID_BUSINESS_LOGIN:'This workspace sign-in link has expired or was already used. Sign in again.',
  BUSINESS_DOMAINS_NOT_CONFIGURED:'Business addresses are not configured on this deployment.',
  GOOGLE_NOT_CONFIGURED:
    "Google sign-in needs its OAuth client configuration before it can be tested.",
  GOOGLE_ACCOUNT_NOT_MIGRATED:
    "This Google account is not linked to an imported Afyadawa account. Use your existing sign-in method.",
  GOOGLE_RATE_LIMITED: "Google sign-in is temporarily rate limited. Please try again shortly.",
  AUTH_ORIGIN_NOT_CONFIGURED:
    "Sign-in is not configured for this website. Please contact your platform administrator.",
  AUTH_ORIGIN_INVALID:
    "The sign-in website address is invalid in the deployment settings. Please contact your platform administrator.",
  AUTH_ORIGIN_MISMATCH:
    "Sign-in is configured for a different website address. Please contact your platform administrator.",
  AMBIGUOUS_AUTH_ENVIRONMENT:
    "Sign-in has conflicting environment settings. Please contact your platform administrator.",
  AUTH_DATABASE_NOT_CONFIGURED:
    "The sign-in database is not configured. Please contact your platform administrator.",
  DEVELOPMENT_LOCALHOST_ONLY:
    "This deployment is using local development settings. Please contact your platform administrator.",
  LOCAL_PREVIEW_ONLY:
    "This deployment is using local preview settings. Please contact your platform administrator.",
  MIGRATION_NOT_ACTIVATED:
    "Sign-in has not been activated for this deployment. Please contact your platform administrator.",
  NATIVE_BACKEND_NOT_READY:
    "The production sign-in service has not been set up yet. Please contact your platform administrator.",
  AUTH_RATE_LIMITED: "Too many sign-in attempts. Try again in 15 minutes.",
  INVALID_SESSION: "Your session has ended. Sign in again.",
  SESSION_REVOKED: "Your account changed. Sign in again.",
};

export function primaryAuthMessage(code: string, status: number) {
  return (
    messages[code] ??
    (status >= 500
      ? "Sign-in is temporarily unavailable. Try again shortly."
      : "Sign-in could not be verified. Check your account and try again.")
  );
}

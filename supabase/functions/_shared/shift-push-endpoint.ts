/** Public push providers only; never send VAPID credentials to arbitrary hosts. */
export function isAllowedShiftPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 2048 || /[^!-~]|[\\#]/.test(endpoint))
    return false;
  return /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+notify\.windows\.com)(?::443)?\/[^\s\\#]+$/i.test(
    endpoint,
  );
}
export const SHIFT_PUSH_UNSUPPORTED =
  "This browser returned an unsupported push service. Open Afyadawa in Chrome, Edge, Firefox or Safari to enable push reminders. Email reminders remain available.";

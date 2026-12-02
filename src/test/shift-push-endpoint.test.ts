import { expect, it } from "vitest";
import { isAllowedShiftPushEndpoint } from "../../supabase/functions/_shared/shift-push-endpoint";
it.each([
  "https://fcm.googleapis.com/fcm/send/fixture",
  "https://fcm.googleapis.com:443/wp/fixture",
  "HTTPS://FCM.GOOGLEAPIS.COM:443/wp/fixture",
  "https://updates.push.services.mozilla.com/wpush/v2/fixture",
  "https://web.push.apple.com/fixture",
  "https://wns2-example.notify.windows.com:443/w/?token=fixture",
])("accepts supported HTTPS browser endpoints: %s", (endpoint) =>
  expect(isAllowedShiftPushEndpoint(endpoint)).toBe(true),
);
it.each([
  "http://fcm.googleapis.com/fcm/send/fixture",
  "https://fcm.googleapis.com:444/wp/fixture",
  "https://fcm.googleapis.com.attacker.test/fixture",
  "https://fcm.googleapis.com@attacker.test/fixture",
  "https://user@fcm.googleapis.com/fixture",
  "https://127.0.0.1/fixture",
  "https://example.test/push/fixture",
  "https://fcm.googleapis.com/fixture#fragment",
  "https://fcm.googleapis.com/fixture\n",
  "https://.notify.windows.com/fixture",
  "https://fcm.googleapis.com/" + "a".repeat(2048),
  null,
])("refuses unsupported or malformed endpoints: %s", (endpoint) =>
  expect(isAllowedShiftPushEndpoint(endpoint)).toBe(false),
);

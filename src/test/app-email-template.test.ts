import { expect, it } from "vitest";
import { appEmailTemplate } from "@/lib/app-email-template";
it("personalizes both formats, escapes names and retains the exact account action", () => {
  const link = "https://www.afyadawa.co.tz/reset-password#native_reset=example-token";
  const m = appEmailTemplate({
    to: "issa@example.test",
    name: "Issa <Test>",
    subject: "Reset your password",
    text: `Choose a password: ${link}`,
  });
  expect(m.text).toContain("Hello Issa <Test>,");
  expect(m.html).toContain("Issa &#60;Test&#62;");
  expect(m.html).toContain(`href="${link}"`);
  expect(m.text).toContain(link);
  expect(m.html).toContain("Set your password");
  expect(m.html).not.toContain("cloudhike.dev");
});
it("keeps report content inside a single branded document and adds the addressee", () => {
  const m = appEmailTemplate({
    to: "manager@example.test",
    name: "Amina",
    subject: "Daily report",
    text: "Sales TZS 100",
    html: "<!doctype html><html><body><table><tr><td>Sales TZS 100</td></tr></table></body></html>",
  });
  expect(m.html.match(/<body\b/g)).toHaveLength(1);
  expect(m.html).toContain("Amina");
  expect(m.html).toContain("Sales TZS 100");
  expect(m.text).toContain("Hello Amina,");
});
it("preserves complete branded report layouts without wrapping them in a second email shell", () => {
  const html = '<!doctype html><html><body><header>Report branding</header><main>Daily Operational Report</main></body></html>';
  const message = appEmailTemplate({
    to: "manager@example.test",
    subject: "Daily report",
    text: "Daily Operational Report",
    html,
    standalone: true,
  });
  expect(message.html).toBe(html);
  expect(message.html).not.toContain("Your pharmacy and supplier workspace");
  expect(message.text).toBe("Daily Operational Report");
});

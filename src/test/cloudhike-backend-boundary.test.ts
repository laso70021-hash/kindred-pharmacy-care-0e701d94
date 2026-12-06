import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const retired = ["supa", "base"].join("");
function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = resolve(directory, entry.name);
    return entry.isDirectory() ? sources(file) : /\.(ts|tsx)$/.test(file) ? [file] : [];
  });
}
describe("CloudHike backend boundary", () => {
  it("has no retired SDK, endpoint, environment setting or integration in application/tests", () => {
    for (const file of sources(resolve("src"))) {
      const code = readFileSync(file, "utf8");
      expect(code.toLowerCase(), file).not.toContain(retired);
    }
    const manifest = JSON.parse(readFileSync("package.json", "utf8"));
    expect(
      Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }).some((name) =>
        name.includes(retired),
      ),
    ).toBe(false);
    expect(existsSync(`src/integrations/${retired}`)).toBe(false);
  });
  it("uses direct native clients without test-only or Vite provider substitution", () => {
    for (const file of ["vite.config.ts", "vitest.config.ts"]) {
      expect(readFileSync(file, "utf8").toLowerCase()).not.toContain(retired);
    }
    const client = readFileSync("src/lib/cloudhike-browser-client.ts", "utf8");
    expect(client).toContain("/api/cloudhike-auth");
    expect(client).toContain("/api/cloudhike-workspace");
    expect(client).not.toContain("createClient(");
    expect(readFileSync("src/lib/cloudhike-server-client.server.ts", "utf8")).toContain(
      "nativeRequestIdentity",
    );
  });
});

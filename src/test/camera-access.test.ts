import { describe, expect, it } from "vitest";
import { cameraAccessMessage } from "@/lib/camera-access";

describe("camera permission recovery", () => {
  it("explains browser and device permission denial without reporting it as missing hardware", () => {
    const message = cameraAccessMessage(new DOMException("denied", "NotAllowedError"));
    expect(message).toContain("site's browser permissions");
    expect(message).toContain("privacy settings");
    expect(message).toContain("in-app browser");
    expect(message).not.toContain("No camera was found");
  });
  it("distinguishes insecure and embedded policy restrictions", () => {
    expect(cameraAccessMessage(null, false)).toContain("HTTPS or localhost");
    expect(cameraAccessMessage(null, true, false)).toContain("window blocks");
  });
  it("offers the appropriate recovery for missing or busy hardware", () => {
    expect(cameraAccessMessage({ name: "NotFoundError" })).toContain("No camera was found");
    expect(cameraAccessMessage({ name: "NotReadableError" })).toContain("Close other apps");
  });
});

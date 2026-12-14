import { beforeAll, describe, expect, it } from "vitest";
import { generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose";
import { verifyGoogleIdentity } from "@/lib/primary-google.server";

let privateKey: CryptoKey, keys: JWTVerifyGetKey;
beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  keys = async () => pair.publicKey;
});
async function token(overrides: Record<string, unknown> = {}) {
  return new SignJWT({
    sub: "google-subject",
    email: "same-email@example.test",
    email_verified: true,
    nonce: "flow-nonce",
    ...overrides,
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer("https://accounts.google.com")
    .setAudience("configured-client")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);
}
describe("Google identity verification", () => {
  it("returns the signed provider subject, never an email-based identity", async () => {
    expect(
      await verifyGoogleIdentity(await token(), "configured-client", "flow-nonce", keys),
    ).toEqual({ subject: "google-subject", email: "same-email@example.test" });
  });
  it("rejects another OAuth client's token", async () => {
    await expect(
      verifyGoogleIdentity(await token(), "other-client", "flow-nonce", keys),
    ).rejects.toMatchObject({ code: "GOOGLE_IDENTITY_REJECTED" });
  });
  it.each([
    { nonce: "other-flow" },
    { email_verified: false },
    { azp: "other-client" },
    { sub: "" },
  ])("rejects invalid account or flow claims %o", async (claims) => {
    await expect(
      verifyGoogleIdentity(await token(claims), "configured-client", "flow-nonce", keys),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("rejects expired tokens and unsigned tokens", async () => {
    const expired = await new SignJWT({
      sub: "google-subject",
      nonce: "flow-nonce",
      email_verified: true,
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer("https://accounts.google.com")
      .setAudience("configured-client")
      .setIssuedAt(1)
      .setExpirationTime(2)
      .sign(privateKey);
    await expect(
      verifyGoogleIdentity(expired, "configured-client", "flow-nonce", keys),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      verifyGoogleIdentity("eyJhbGciOiJub25lIn0.e30.", "configured-client", "flow-nonce", keys),
    ).rejects.toMatchObject({ status: 401 });
  });
});

import { authServiceUnavailable } from "./continuity-identity.server";

/** Retry a transport/provider failure once. A credential, MFA or rate-limit denial is final. */
export async function retryPrimarySignIn<T extends { error: unknown }>(
  attempt: () => Promise<T>,
): Promise<T> {
  for (let index = 0; index < 2; index++) {
    try {
      const result = await attempt();
      if (index === 1 || !authServiceUnavailable(result.error)) return result;
    } catch (error) {
      if (index === 1 || !authServiceUnavailable(error)) throw error;
    }
  }
  throw new Error("Primary sign-in did not return a result");
}

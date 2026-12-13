/** Bound session work without replaying it, including transports that never settle. */
export async function authStartupRead<T>(read: PromiseLike<T>, milliseconds = 25000, timeoutMessage = 'Sign-in verification timed out. Try again.'): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(read),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error(timeoutMessage), { name: "TimeoutError" })), milliseconds);
      }),
    ]);
  } finally { clearTimeout(timer); }
}

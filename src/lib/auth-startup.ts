/** Bound read-only startup work, including transports that never settle. */
export async function authStartupRead<T>(read: PromiseLike<T>, milliseconds = 25000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(read),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Sign-in verification timed out. Try again.')), milliseconds);
      }),
    ]);
  } finally { clearTimeout(timer); }
}

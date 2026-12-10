export const NEW_PASSWORD_MIN_LENGTH = 8;
export const NEW_PASSWORD_MAX_LENGTH = 72;

/** Match the server's bcrypt input limit without changing the submitted secret. */
export function newPasswordError(password: string, confirmation?: string): string | null {
  if (password.length < NEW_PASSWORD_MIN_LENGTH) return 'Use at least 8 characters for your password.';
  if (password.length > NEW_PASSWORD_MAX_LENGTH || new TextEncoder().encode(password).length > 72)
    return 'Your password is too long. Use fewer characters.';
  if (confirmation !== undefined && password !== confirmation) return 'The passwords do not match. Enter the same password in both fields.';
  return null;
}

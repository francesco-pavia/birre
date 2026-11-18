/** Invitation tokens are 32 random bytes encoded as lowercase hex (SHA-256 input). */
export const INVITE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

export function normalizeInviteToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim().toLowerCase();
  return INVITE_TOKEN_PATTERN.test(token) ? token : null;
}

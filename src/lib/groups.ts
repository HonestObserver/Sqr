/**
 * Pure validation helpers for creating and joining groups.
 * Zero React, Next.js, or Supabase imports.
 */

const INVITE_CODE_PATTERN = /^[a-zA-Z0-9_-]{4,64}$/;
const MAX_GROUP_NAME_LENGTH = 80;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

/**
 * Extract and trim an invite code from either a raw code or a pasted
 * `/join/<code>` URL/path.
 */
export function normalizeInviteCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  const joinMatch = /\/join\/([^/?#]+)/i.exec(trimmed);
  if (joinMatch?.[1]) {
    try {
      return decodeURIComponent(joinMatch[1]).trim();
    } catch {
      return joinMatch[1].trim();
    }
  }

  return trimmed;
}

export function validateInviteCode(input: string): ValidationResult<string> {
  const code = normalizeInviteCode(input);
  if (!code) {
    return { ok: false, error: 'Enter an invite code.' };
  }
  if (!INVITE_CODE_PATTERN.test(code)) {
    return {
      ok: false,
      error: 'Invite code must be 4–64 letters, numbers, hyphens, or underscores.',
    };
  }
  return { ok: true, value: code };
}

export function validateGroupName(input: string): ValidationResult<string> {
  const name = input.trim();
  if (!name) {
    return { ok: false, error: 'Enter a group name.' };
  }
  if (name.length > MAX_GROUP_NAME_LENGTH) {
    return {
      ok: false,
      error: `Group name must be ${MAX_GROUP_NAME_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, value: name };
}

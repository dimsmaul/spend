// Who counts as a member of this app.
import type { SignedInUser } from "./gate.ts";

/** Accounts older than this existed before the app had invitations. */
export const TRUSTED_BEFORE = "2026-12-01T08:55:53Z";

/**
 * A member is an account that already existed, or one that was invited (`invited_at` is written by
 * the server only). An account someone registered by themself is neither, even while public
 * sign-ups are on.
 */
export const isMember = (user: SignedInUser) =>
  !!user.invited_at || Date.parse(user.created_at ?? "") < Date.parse(TRUSTED_BEFORE);

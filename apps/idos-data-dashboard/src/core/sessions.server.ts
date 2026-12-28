import { createCookieSessionStorage, type Session as RouterSession } from "react-router";

import { SERVER_ENV } from "./envFlags.server";

export interface Session {
  // Profile creation
  proofMessage: string;
  profileUserId: string;
  walletNotBefore: string;
  walletNotAfter: string;

  // Wallet sign-in (see wallet-sign-in.server.ts)
  signInNonce: string;
  signedInUserId: string;
  signedInWalletIdentifiers: string[];
  // Sign-in time (ms); sign-ins older than SIGN_IN_MAX_AGE_MS are not used
  signedInAt: number;
}

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24;

/** How long a wallet sign-in lets the visitor act on their profile. */
export const SIGN_IN_MAX_AGE_MS = 30 * 60 * 1000;

export const sessionStorage = createCookieSessionStorage<Session>({
  cookie: {
    // __Host- stops sibling subdomains from planting or shadowing the cookie (session fixation); it requires Secure.
    name: SERVER_ENV.SECURE_AUTH_COOKIE ? "__Host-session" : "__session",
    secrets: [SERVER_ENV.SECRET_KEY_BASE],
    sameSite: "lax",
    path: "/",
    secure: SERVER_ENV.SECURE_AUTH_COOKIE,
    httpOnly: true,
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
});

export type SignedInSession = { userId: string; walletIdentifiers: string[] };

/**
 * The profile the visitor proved they own with a wallet sign-in, or undefined when they
 * haven't or it is too old. The cookie's maxAge alone is not enough: every commit extends it.
 */
export function getSignedInProfile(session: RouterSession<Session>): SignedInSession | undefined {
  const signedInAt = session.get("signedInAt");
  const userId = session.get("signedInUserId");
  const walletIdentifiers = session.get("signedInWalletIdentifiers");

  if (typeof signedInAt !== "number" || !Number.isFinite(signedInAt)) return undefined;
  const ageMs = Date.now() - signedInAt;
  if (ageMs < 0 || ageMs > SIGN_IN_MAX_AGE_MS) return undefined;
  if (!userId || !Array.isArray(walletIdentifiers)) return undefined;

  return { userId, walletIdentifiers };
}

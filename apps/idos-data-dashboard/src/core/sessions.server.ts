import { createCookieSessionStorage } from "react-router";

import { SERVER_ENV } from "./envFlags.server";

export interface Session {
  // Profile creation
  proofMessage: string;
  profileUserId: string;
  walletNotBefore: string;
  walletNotAfter: string;
}

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24;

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

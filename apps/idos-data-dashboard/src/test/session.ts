import { type Session, sessionStorage } from "@/core/sessions.server";

/** A Cookie header for a session holding these values. */
export async function sessionCookie(values: Partial<Session>): Promise<string> {
  const session = await sessionStorage.getSession();
  for (const [key, value] of Object.entries(values)) {
    session.set(key as keyof Session, value as never);
  }
  return (await sessionStorage.commitSession(session)).split(";")[0] ?? "";
}

/** A Cookie header for a visitor who signed in with a wallet just now. */
export function signedInCookie(
  userId: string,
  walletIdentifiers: string[],
  signedInAt = Date.now(),
) {
  return sessionCookie({
    signedInUserId: userId,
    signedInWalletIdentifiers: walletIdentifiers,
    signedInAt,
  });
}

export async function readSession(response: Response) {
  return sessionStorage.getSession(response.headers.get("set-cookie")?.split(";")[0]);
}

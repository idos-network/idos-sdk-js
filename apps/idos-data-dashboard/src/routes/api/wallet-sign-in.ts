import * as Sentry from "@sentry/react-router";
import { z } from "zod";

import { serverIdosNodeUrl } from "@/core/config.server";
import { sessionStorage } from "@/core/sessions.server";
import { completeWalletSignIn, requestWalletSignIn } from "@/core/wallet-sign-in.server";

import type { Route } from "./+types/wallet-sign-in";

/** Starts a wallet sign-in: returns the message the wallet signs. */
export async function loader({ request }: Route.LoaderArgs) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));

  let challenge: Awaited<ReturnType<typeof requestWalletSignIn>>;
  try {
    challenge = await requestWalletSignIn(serverIdosNodeUrl());
  } catch (error) {
    console.error("Failed to request a sign-in challenge", error);
    Sentry.captureException(error);
    return Response.json({ error: "Sign-in is not available right now" }, { status: 502 });
  }

  session.set("signInNonce", challenge.nonce);

  return Response.json(
    { message: challenge.message },
    { headers: { "Set-Cookie": await sessionStorage.commitSession(session) } },
  );
}

const SignInSchema = z.object({
  sender: z.string().regex(/^[0-9a-fA-F]+$/),
  signature: z.string().min(1),
  signatureType: z.string().min(1),
});

export type WalletSignInData = z.infer<typeof SignInSchema>;

/** Completes the sign-in with the wallet's signature and remembers the signed-in profile. */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const parsed = SignInSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid sign-in data" }, { status: 400 });
  }

  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const nonce = session.get("signInNonce");

  // A nonce signs in once, and a new attempt drops the previous sign-in.
  session.unset("signInNonce");
  session.unset("signedInUserId");
  session.unset("signedInWalletIdentifiers");
  session.unset("signedInAt");
  const headers = async () => ({ "Set-Cookie": await sessionStorage.commitSession(session) });

  if (!nonce) {
    return Response.json(
      { error: "Sign-in was not started" },
      { status: 400, headers: await headers() },
    );
  }

  try {
    const profile = await completeWalletSignIn(serverIdosNodeUrl(), nonce, parsed.data);
    session.set("signedInUserId", profile.userId);
    session.set("signedInWalletIdentifiers", profile.walletIdentifiers);
    session.set("signedInAt", Date.now());
  } catch (error) {
    console.error("Wallet sign-in failed", error);
    return Response.json({ error: "Sign-in failed" }, { status: 401, headers: await headers() });
  }

  return Response.json({ signedIn: true }, { headers: await headers() });
}

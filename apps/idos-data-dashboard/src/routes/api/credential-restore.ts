import { getUserAsInserter } from "@idos-network/kwil-infra/actions";
import * as Sentry from "@sentry/react-router";
import { z } from "zod";

import { getInserterKwilClient } from "@/core/inserter.server";
import { credentialRestoreStatus, prepareCredentialRestore } from "@/core/relay.server";
import { getSignedInProfile, sessionStorage } from "@/core/sessions.server";

import type { Route } from "./+types/credential-restore";

const NOT_SIGNED_IN = { error: "Sign in with your wallet first" };

/** Whether an issuer can restore a credential for the signed-in profile. */
export async function loader({ request }: Route.LoaderArgs) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const signedIn = getSignedInProfile(session);
  if (!signedIn) return Response.json(NOT_SIGNED_IN, { status: 401 });

  try {
    return Response.json({ restorable: await credentialRestoreStatus(signedIn.userId) });
  } catch (error) {
    console.error("Failed to check credential restore", error);
    Sentry.captureException(error);
    return Response.json(
      { error: "Credential restore is not available right now" },
      { status: 502 },
    );
  }
}

const RestoreSchema = z.object({ recipientWallet: z.string().min(1) });

export type CredentialRestoreData = z.infer<typeof RestoreSchema>;

// EVM addresses differ only in their checksum's letter case; other identifiers are exact.
function sameWallet(a: string, b: string): boolean {
  return a.startsWith("0x") && b.startsWith("0x") ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/**
 * Asks the issuer to prepare the credential again for the signed-in profile: encrypted to the
 * profile's current key, and signed for one of its wallets to store.
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const signedIn = getSignedInProfile(session);
  if (!signedIn) return Response.json(NOT_SIGNED_IN, { status: 401 });

  const parsed = RestoreSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid restore request" }, { status: 400 });
  }

  // The credential lands in the profile of the wallet that stores it, so it must be this one's.
  const { recipientWallet } = parsed.data;
  if (!signedIn.walletIdentifiers.some((wallet) => sameWallet(wallet, recipientWallet))) {
    return Response.json({ error: "The wallet is not in this profile" }, { status: 403 });
  }

  try {
    // From the network, not the browser: only the profile's own key may receive the content.
    const user = await getUserAsInserter(await getInserterKwilClient(), { id: signedIn.userId });
    if (!user) throw new Error("The profile was not found");

    const prepared = await prepareCredentialRestore({
      userId: signedIn.userId,
      recipientEncryptionPublicKey: user.recipient_encryption_public_key,
      recipientWallet,
    });
    return Response.json(prepared);
  } catch (error) {
    console.error("Failed to prepare the credential restore", error);
    Sentry.captureException(error);
    return Response.json({ error: "Failed to prepare the credential" }, { status: 502 });
  }
}

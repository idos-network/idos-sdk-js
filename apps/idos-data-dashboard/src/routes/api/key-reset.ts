import { getUserAsInserter, updateUserPubKeyAsInserter } from "@idos-network/kwil-infra/actions";
import { base64Decode } from "@idos-network/utils/codecs";
import * as Sentry from "@sentry/react-router";
import { z } from "zod";

import { getInserterKwilClient } from "@/core/inserter.server";
import { isKeyResetAllowed, spendKeyResetAllowance } from "@/core/key-reset-allowlist.server";
import { getSignedInProfile, sessionStorage } from "@/core/sessions.server";

import type { Route } from "./+types/key-reset";

const NOT_SIGNED_IN = { error: "Sign in with your wallet first" };

/** Whether the signed-in profile may set up a new encryption key. */
export async function loader({ request }: Route.LoaderArgs) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const signedIn = getSignedInProfile(session);
  if (!signedIn) return Response.json(NOT_SIGNED_IN, { status: 401 });

  try {
    return Response.json({ allowed: await isKeyResetAllowed(signedIn.userId) });
  } catch (error) {
    console.error("Failed to check the key reset allowance", error);
    Sentry.captureException(error);
    return Response.json({ error: "Key reset is not available right now" }, { status: 503 });
  }
}

function isEncryptionPublicKey(value: string): boolean {
  try {
    return base64Decode(value).length === 32;
  } catch {
    return false;
  }
}

const KeyResetSchema = z.object({
  recipientEncryptionPublicKey: z.string().refine(isEncryptionPublicKey),
});

export type KeyResetData = z.infer<typeof KeyResetSchema>;

class KeyResetRefusedError extends Error {}

/**
 * Writes the signed-in profile's new MPC-stored key, as the profile's inserter, and uses up
 * the profile's key reset allowance. Repeating it with the key already written succeeds.
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const signedIn = getSignedInProfile(session);
  if (!signedIn) return Response.json(NOT_SIGNED_IN, { status: 401 });

  const parsed = KeyResetSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid encryption key" }, { status: 400 });
  }

  const { userId } = signedIn;
  const { recipientEncryptionPublicKey } = parsed.data;

  try {
    const kwilClient = await getInserterKwilClient();
    const allowed = await spendKeyResetAllowance(userId, async () => {
      const user = await getUserAsInserter(kwilClient, { id: userId });
      if (!user) throw new Error("The profile was not found");
      if (user.encryption_password_store !== "mpc") {
        throw new KeyResetRefusedError("Only an MPC-stored key can be set up again");
      }
      // An earlier attempt wrote it and stopped before the allowance was used up.
      if (user.recipient_encryption_public_key === recipientEncryptionPublicKey) return;

      await updateUserPubKeyAsInserter(kwilClient, {
        id: userId,
        recipient_encryption_public_key: recipientEncryptionPublicKey,
        encryption_password_store: "mpc",
      });
    });

    if (!allowed) {
      return Response.json(
        { error: "Key reset is not available for this profile" },
        { status: 403 },
      );
    }
  } catch (error) {
    if (error instanceof KeyResetRefusedError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    console.error("Failed to write the new encryption key", error);
    Sentry.captureException(error);
    return Response.json({ error: "Failed to set up the new key" }, { status: 500 });
  }

  return Response.json({ updated: true });
}

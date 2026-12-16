import { z } from "zod";

import { relayUrl } from "@/core/config.server";
import { SERVER_ENV } from "@/core/envFlags.server";

const RELAY_TIMEOUT_MS = 15_000;

const RestoreStatusSchema = z.object({ restorable: z.boolean() });

/** A credential its issuer prepared for the user: signed, and encrypted to the user's key. */
export const PreparedCredentialSchema = z.object({
  issuerAuthPublicKey: z.string().min(1),
  publicNotes: z.string().min(1),
  publicNotesSignature: z.string().min(1),
  broaderSignature: z.string().min(1),
  encryptorPublicKey: z.string().min(1),
  contentUri: z.string().min(1),
  contentSize: z.number().int().positive(),
  contentHash: z.string().min(1),
  /** Base64 ciphertext, which the browser uploads to the blob gateway. */
  content: z.string().min(1),
});

export type PreparedCredential = z.infer<typeof PreparedCredentialSchema>;

/** Whether Relay can be called. Without it, no credential is restorable. */
export function isRelayConfigured(): boolean {
  return Boolean(SERVER_ENV.RELAY_URL && SERVER_ENV.RELAY_API_KEY);
}

async function relayPost<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${relayUrl()}${path}`, {
    method: "POST",
    signal: AbortSignal.timeout(RELAY_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SERVER_ENV.RELAY_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Relay ${path} failed with status ${response.status}`);
  }

  return schema.parse(await response.json());
}

/** Whether the credential's issuer can restore a credential for this profile. */
export async function credentialRestoreStatus(userId: string): Promise<boolean> {
  if (!isRelayConfigured()) return false;

  const { restorable } = await relayPost(
    "/credential-restore/status",
    { userId },
    RestoreStatusSchema,
  );
  return restorable;
}

export async function prepareCredentialRestore(params: {
  userId: string;
  recipientEncryptionPublicKey: string;
  recipientWallet: string;
}): Promise<PreparedCredential> {
  return relayPost("/credential-restore/prepare", params, PreparedCredentialSchema);
}

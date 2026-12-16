import type { idOSClientLoggedIn, idOSCredentialListItem } from "@idos-network/client";

import { isEncryptionKeyResetError } from "@idos-network/client";
import { createPreliminaryCredential } from "@idos-network/kwil-infra/actions";
import { base64Decode, hexEncode, sha256Hash, utf8Encode } from "@idos-network/utils/codecs";

import { isDecryptionFailure } from "@/lib/key-reset";

/** A credential its issuer prepared again: signed, and encrypted to the profile's current key. */
export type PreparedCredential = {
  issuerAuthPublicKey: string;
  publicNotes: string;
  publicNotesSignature: string;
  broaderSignature: string;
  encryptorPublicKey: string;
  contentUri: string;
  contentSize: number;
  contentHash: string;
  /** Base64 ciphertext. */
  content: string;
};

type CleanupClient = Pick<
  idOSClientLoggedIn,
  | "getAllCredentials"
  | "getCredentialContent"
  | "getCredentialById"
  | "removeCredential"
  | "kwilClient"
  | "blobGateway"
>;

export type CredentialScan = {
  readable: idOSCredentialListItem[];
  /** Credentials the profile's current key can't decrypt. */
  unreadable: idOSCredentialListItem[];
};

/**
 * Sorts the profile's own credentials by whether its current key opens them. A credential that
 * fails for any other reason, such as a network error, is in neither list.
 */
export async function scanOwnCredentials(client: CleanupClient): Promise<CredentialScan> {
  const credentials = await client.getAllCredentials();
  const scan: CredentialScan = { readable: [], unreadable: [] };

  // One at a time: the first one may have to wait for the user to unlock the enclave.
  for (const credential of credentials) {
    if (credential.original_id || !credential.public_notes) continue;
    try {
      await client.getCredentialContent(credential.id);
      scan.readable.push(credential);
    } catch (error) {
      if (isEncryptionKeyResetError(error)) throw error;
      if (isDecryptionFailure(error)) scan.unreadable.push(credential);
    }
  }

  return scan;
}

/** The `id` in a credential's public notes, which the network keeps unique per issuer. */
export function verifiableCredentialId(publicNotes: string): string | undefined {
  try {
    const id = (JSON.parse(publicNotes) as { id?: unknown } | null)?.id;
    return typeof id === "string" && id !== "" ? id : undefined;
  } catch {
    return undefined;
  }
}

/** The wallet a credential is signed for: the caller the network sees, as the SDK stores it. */
export function credentialRecipientWallet(client: {
  walletType: string;
  walletIdentifier: string;
  walletPublicKey?: string;
}): string {
  if (client.walletType === "NEAR") {
    if (!client.walletPublicKey) throw new Error("NEAR wallet public key is required");
    return client.walletPublicKey;
  }
  return client.walletIdentifier;
}

/** A UUID (version 8) derived from the value, so retrying with the same input reuses it. */
export function derivedUuid(purpose: string, value: string): string {
  const bytes = sha256Hash(utf8Encode(`${purpose}:${value}`)).slice(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x80;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = hexEncode(bytes, true);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export type RestoreResult = {
  restored: boolean;
  /** Ids of the unreadable credentials the restored one replaced. */
  replacedIds: string[];
};

/**
 * Stores the credential its issuer prepared again, in place of the unreadable one it replaces.
 *
 * Safe to run again after it stops at any step: ids come from the content URI, so a retry finds
 * the credential an earlier attempt created or staged.
 */
export async function restoreCredential(
  client: CleanupClient,
  prepared: PreparedCredential,
  scan: CredentialScan,
): Promise<RestoreResult> {
  const credentialId = derivedUuid("credential", prepared.contentUri);
  const requestId = derivedUuid("request", prepared.contentUri);
  const vcId = verifiableCredentialId(prepared.publicNotes);
  const isSameCredential = (credential: idOSCredentialListItem) =>
    vcId !== undefined &&
    credential.issuer_auth_public_key === prepared.issuerAuthPublicKey &&
    verifiableCredentialId(credential.public_notes) === vcId;

  if (
    (await client.getCredentialById(credentialId)) ||
    scan.readable.some((credential) => isSameCredential(credential))
  ) {
    return { restored: false, replacedIds: [] };
  }

  // The network keeps one credential per id and issuer, so the unreadable one goes first.
  const replaced = scan.unreadable.filter((credential) => isSameCredential(credential));
  for (const credential of replaced) {
    await client.removeCredential(credential.id);
  }

  try {
    await createPreliminaryCredential(client.kwilClient, {
      request_id: requestId,
      credential_id: credentialId,
      issuer_auth_public_key: prepared.issuerAuthPublicKey,
      encryptor_public_key: prepared.encryptorPublicKey,
      content_uri: prepared.contentUri,
      content_size: prepared.contentSize,
      content_hash: prepared.contentHash,
      public_notes: prepared.publicNotes,
      public_notes_signature: prepared.publicNotesSignature,
      broader_signature: prepared.broaderSignature,
    });
  } catch (error) {
    // An earlier attempt staged it and stopped before the upload.
    const staged =
      error instanceof Error && error.message.includes("reserved in a pending preliminary");
    if (!staged) throw error;
  }

  try {
    await client.blobGateway.uploadCredentialBlobs({
      requestId,
      credentialIds: [credentialId],
      original: base64Decode(prepared.content),
    });
  } catch (error) {
    // The upload may have finished even though its response was lost.
    const created = await client.getCredentialById(credentialId).catch(() => undefined);
    if (!created) throw error;
  }

  return { restored: true, replacedIds: replaced.map((credential) => credential.id) };
}

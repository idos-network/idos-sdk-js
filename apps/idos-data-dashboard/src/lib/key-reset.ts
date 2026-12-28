import type { idOSClientLoggedIn } from "@idos-network/client";

import { isEncryptionKeyResetError } from "@idos-network/client";
import { base64Encode, hexDecode, hexEncode, utf8Encode } from "@idos-network/utils/codecs";

import type { PreparedCredential } from "@/lib/credential-restore";

/** Fired on `document` when the enclave can't open the profile's key and a new one is needed. */
export const KEY_RESET_NEEDED_EVENT = "idos:key-reset-needed";

/** Fired on `document` when a credential can't be decrypted with the profile's current key. */
export const CREDENTIAL_UNREADABLE_EVENT = "idos:credential-unreadable";

export function isDecryptionFailure(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith("Couldn't decrypt");
}

/** Tells the page about errors that need the new key screen or the credential cleanup. */
export function reportEncryptionError(error: unknown): void {
  if (typeof document === "undefined") return;

  if (isEncryptionKeyResetError(error)) {
    document.dispatchEvent(new CustomEvent(KEY_RESET_NEEDED_EVENT));
  } else if (isDecryptionFailure(error)) {
    document.dispatchEvent(new CustomEvent(CREDENTIAL_UNREADABLE_EVENT));
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function api<T>(path: string, init?: { method: "POST"; body: unknown }): Promise<T> {
  const response = await fetch(path, {
    method: init?.method ?? "GET",
    credentials: "same-origin",
    headers: init ? { "Content-Type": "application/json" } : undefined,
    body: init ? JSON.stringify(init.body) : undefined,
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string } & T;

  if (!response.ok) {
    throw new ApiError(
      body.error ?? `Request failed with status ${response.status}`,
      response.status,
    );
  }
  return body;
}

/**
 * Proves to the dashboard server which profile the wallet owns: the wallet signs the idOS
 * gateway's sign-in message, and the server completes the sign-in with it.
 */
export async function signInWithWallet(client: idOSClientLoggedIn): Promise<void> {
  const { message } = await api<{ message: string }>("/api/wallet-sign-in");
  const { signer, identifier, signatureType } = client.kwilSigner;
  const bytes = utf8Encode(message);

  let signature: Uint8Array;
  if (typeof signer === "function") {
    signature = await signer(bytes);
  } else {
    // An ethers signer, as the gateway's own sign-in uses it.
    const hex = await signer.signMessage(bytes);
    signature = hexDecode(hex.replace(/^0x/i, ""));
  }

  await api("/api/wallet-sign-in", {
    method: "POST",
    body: {
      sender: hexEncode(identifier, true),
      signature: base64Encode(signature),
      signatureType,
    },
  });
}

/** Runs `request`, signing in with the wallet first if the server asks for it. */
export async function withWalletSignIn<T>(
  client: idOSClientLoggedIn,
  request: () => Promise<T>,
): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }
  await signInWithWallet(client);
  return request();
}

export const keyResetApi = {
  allowed: () => api<{ allowed: boolean }>("/api/key-reset").then((body) => body.allowed),
  writeKey: (recipientEncryptionPublicKey: string) =>
    api("/api/key-reset", { method: "POST", body: { recipientEncryptionPublicKey } }),
  restorable: () =>
    api<{ restorable: boolean }>("/api/credential-restore").then((body) => body.restorable),
  prepareRestore: (recipientWallet: string) =>
    api<PreparedCredential>("/api/credential-restore", {
      method: "POST",
      body: { recipientWallet },
    }),
};

/*
 * After a new key is set up, credentials protected by the previous one are left to deal with.
 * The browser remembers that per profile until it is done, so it is offered again at the next
 * login if it stops halfway.
 */
const CLEANUP_KEY_PREFIX = "idos:credential-cleanup:";

export function markCredentialCleanup(userId: string): void {
  localStorage.setItem(`${CLEANUP_KEY_PREFIX}${userId}`, "1");
}

export function isCredentialCleanupPending(userId: string): boolean {
  return localStorage.getItem(`${CLEANUP_KEY_PREFIX}${userId}`) !== null;
}

export function clearCredentialCleanup(userId: string): void {
  localStorage.removeItem(`${CLEANUP_KEY_PREFIX}${userId}`);
}

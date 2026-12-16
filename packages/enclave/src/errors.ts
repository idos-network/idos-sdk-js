/**
 * Errors an MPC unlock reports when the profile's key can't be opened, and a new key can be set
 * up with `resetUserEncryptionProfile`.
 *
 * The iframe enclave hands errors to the embedding page with postMessage. Structured cloning
 * keeps an error's message but not its class or a custom name, so pages tell these apart with
 * {@link isEncryptionKeyResetError}, which compares messages, and not with `instanceof`.
 */
export const ENCRYPTION_KEY_NOT_STORED_MESSAGE = "No encryption key is stored for this profile";

export const ENCRYPTION_KEY_MISMATCH_MESSAGE =
  "The stored encryption key does not match this profile";

/** The MPC nodes hold no shares under the profile's id. */
export class EncryptionKeyNotStoredError extends Error {
  constructor() {
    super(ENCRYPTION_KEY_NOT_STORED_MESSAGE);
    this.name = "EncryptionKeyNotStoredError";
  }
}

/**
 * The shares under the profile's id derive a different key than the profile's. This is what a
 * reset leaves when it stops after storing the new shares and before the profile gets the new key.
 */
export class EncryptionKeyMismatchError extends Error {
  constructor() {
    super(ENCRYPTION_KEY_MISMATCH_MESSAGE);
    this.name = "EncryptionKeyMismatchError";
  }
}

/** True for an error, or its structured clone, that means the profile needs a new key. */
export function isEncryptionKeyResetError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("message" in error)) return false;

  const { message } = error;
  return (
    message === ENCRYPTION_KEY_NOT_STORED_MESSAGE || message === ENCRYPTION_KEY_MISMATCH_MESSAGE
  );
}

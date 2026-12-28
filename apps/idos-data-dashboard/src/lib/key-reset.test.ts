import {
  ENCRYPTION_KEY_MISMATCH_MESSAGE,
  ENCRYPTION_KEY_NOT_STORED_MESSAGE,
} from "@idos-network/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  CREDENTIAL_UNREADABLE_EVENT,
  KEY_RESET_NEEDED_EVENT,
  clearCredentialCleanup,
  isCredentialCleanupPending,
  markCredentialCleanup,
  reportEncryptionError,
  signInWithWallet,
  withWalletSignIn,
} from "./key-reset";

type Client = Parameters<typeof signInWithWallet>[0];

function clientWith(signer: unknown): Client {
  return {
    kwilSigner: { signer, identifier: new Uint8Array([0xab, 0x12]), signatureType: "secp256k1_ep" },
  } as unknown as Client;
}

describe("key reset helpers", () => {
  const fetchMock = vi.fn();
  const store = new Map<string, string>();

  beforeEach(() => {
    fetchMock.mockReset();
    store.clear();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("document", new EventTarget());
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [ENCRYPTION_KEY_NOT_STORED_MESSAGE, KEY_RESET_NEEDED_EVENT],
    [ENCRYPTION_KEY_MISMATCH_MESSAGE, KEY_RESET_NEEDED_EVENT],
    ["Couldn't decrypt. {}", CREDENTIAL_UNREADABLE_EVENT],
  ])("reports %s as %s", (message, eventName) => {
    const listener = vi.fn();
    document.addEventListener(eventName, listener);

    // As the enclave's error arrives: a plain clone with the message.
    reportEncryptionError(message.startsWith("Couldn't") ? new Error(message) : { message });

    expect(listener).toHaveBeenCalledOnce();
  });

  it("ignores other errors", () => {
    const listener = vi.fn();
    document.addEventListener(KEY_RESET_NEEDED_EVENT, listener);
    document.addEventListener(CREDENTIAL_UNREADABLE_EVENT, listener);

    reportEncryptionError(new Error("Failed to fetch"));

    expect(listener).not.toHaveBeenCalled();
  });

  it("signs the gateway's message with a signer function", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ message: "sign in" }))
      .mockResolvedValueOnce(Response.json({ signedIn: true }));
    const signer = vi.fn(async () => new TextEncoder().encode("sig"));

    await signInWithWallet(clientWith(signer));

    expect(signer).toHaveBeenCalledWith(new TextEncoder().encode("sign in"));
    const [url, init] = fetchMock.mock.calls[1] ?? [];
    expect(url).toBe("/api/wallet-sign-in");
    expect(JSON.parse(init.body)).toEqual({
      sender: "ab12",
      signature: "c2ln",
      signatureType: "secp256k1_ep",
    });
  });

  it("signs with an ethers signer's personal signature", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ message: "sign in" }))
      .mockResolvedValueOnce(Response.json({ signedIn: true }));
    const signMessage = vi.fn(async () => "0x736967");

    await signInWithWallet(clientWith({ signMessage }));

    const [, init] = fetchMock.mock.calls[1] ?? [];
    expect(JSON.parse(init.body).signature).toBe("c2ln");
  });

  it("signs in and retries when the server asks for a sign-in", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ message: "sign in" }))
      .mockResolvedValueOnce(Response.json({ signedIn: true }));
    const request = vi
      .fn()
      .mockRejectedValueOnce(new ApiError("Sign in", 401))
      .mockResolvedValueOnce("ok");

    expect(
      await withWalletSignIn(
        clientWith(async () => new Uint8Array([1])),
        request,
      ),
    ).toBe("ok");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("passes other failures through without a sign-in", async () => {
    const request = vi.fn().mockRejectedValue(new ApiError("Forbidden", 403));

    await expect(withWalletSignIn(clientWith(vi.fn()), request)).rejects.toThrow("Forbidden");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("remembers a pending cleanup per profile", () => {
    markCredentialCleanup("user-a");

    expect(isCredentialCleanupPending("user-a")).toBe(true);
    expect(isCredentialCleanupPending("user-b")).toBe(false);
    clearCredentialCleanup("user-a");
    expect(isCredentialCleanupPending("user-a")).toBe(false);
  });
});

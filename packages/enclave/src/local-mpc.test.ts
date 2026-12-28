import { base64Encode } from "@idos-network/utils/codecs";
import { MemoryStore } from "@idos-network/utils/store";
import { describe, expect, it, vi } from "vitest";

import type { Client as MPCClient } from "./mpc/client.js";

import {
  EncryptionKeyMismatchError,
  EncryptionKeyNotStoredError,
  isEncryptionKeyResetError,
} from "./errors.js";
import { LocalEnclave, type LocalEnclaveOptions } from "./local.js";

// See local.test.ts: the store codec only needs a deterministic key of the right length.
vi.mock("scrypt-js", () => ({
  syncScrypt: (
    password: Uint8Array,
    salt: Uint8Array,
    _n: number,
    _r: number,
    _p: number,
    dkLen: number,
  ) =>
    Uint8Array.from(
      { length: dkLen },
      (_, index) => password[index % password.length] ^ salt[index % salt.length] ^ index,
    ),
}));

// A cheap stand-in for the real KDF that still gives each password and user id its own key.
vi.mock("@idos-network/utils/encryption", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@idos-network/utils/encryption")>();

  return {
    ...actual,
    keyDerivation: vi.fn(async (password: string, salt: string) =>
      Uint8Array.from(
        { length: 32 },
        (_, index) =>
          (password.charCodeAt(index % password.length) * 7 +
            salt.charCodeAt(index % salt.length) +
            index) &
          0xff,
      ),
    ),
  };
});

const userId = "9f51b3b2-4cbe-4c2b-8ea3-0b0c1b2f1a11";
const OLD_PUBLIC_KEY = base64Encode(new Uint8Array(32).fill(1));

/** In-memory MPC nodes: one secret per user id, as the real nodes keep shares by id. */
class FakeMPCNodes {
  readonly secrets = new Map<string, Buffer>();
  readonly uploads: string[] = [];
  readonly downloads: string[] = [];
  uploadStatus = "success";
  downloadStatus: string | undefined;
  /** Whether a download got enough shares to vouch for the secret. */
  verified = true;
  /** Where an upload lands; a different id simulates shares stored under the wrong id. */
  storedUnder = (id: string) => id;

  client(): MPCClient {
    const message = { domain: {}, types: {}, value: {} };

    return {
      downloadRequest: () => ({}),
      downloadMessageToSign: () => message,
      downloadSecret: async (id: string) => {
        this.downloads.push(id);
        if (this.downloadStatus) {
          return { status: this.downloadStatus, secret: undefined, verified: false };
        }

        const secret = this.secrets.get(id);
        return secret
          ? { status: "ok", secret, verified: this.verified }
          : { status: "not-stored", secret: undefined, verified: false };
      },
      getBlindedShares: (secret: Buffer) => [secret],
      uploadRequest: () => ({}),
      uploadMessageToSign: () => message,
      uploadSecret: async (
        id: string,
        _request: unknown,
        _signature: unknown,
        shares: Buffer[],
      ) => {
        this.uploads.push(id);
        if (this.uploadStatus === "success") this.secrets.set(this.storedUnder(id), shares[0]);
        return { status: this.uploadStatus };
      },
    } as unknown as MPCClient;
  }
}

class MPCEnclave extends LocalEnclave {
  confirmations = 0;

  constructor(options: Partial<LocalEnclaveOptions>, nodes: FakeMPCNodes) {
    super({
      userId,
      store: new MemoryStore(),
      walletAddress: "0x0000000000000000000000000000000000000001",
      walletType: "EVM",
      encryptionPasswordStore: "mpc",
      mode: "existing",
      ...options,
    } as LocalEnclaveOptions);
    this.mpcClientInstance = nodes.client();
  }

  async signTypedData(): Promise<string> {
    return "0xsignature";
  }

  async getPasswordContext() {
    return { encryptionPasswordStore: "mpc" } as const;
  }

  protected async confirmUserEncryptionProfileReset(): Promise<void> {
    this.confirmations += 1;
  }
}

describe("LocalEnclave with MPC-stored keys", () => {
  it("reports a missing key when no shares are stored under the profile's id", async () => {
    const nodes = new FakeMPCNodes();
    const enclave = new MPCEnclave({ expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY }, nodes);

    const error = await enclave.getPrivateEncryptionProfile().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EncryptionKeyNotStoredError);
    // The iframe hands the page a structured clone, which keeps only the message.
    expect(isEncryptionKeyResetError(structuredClone(error))).toBe(true);
    expect(isEncryptionKeyResetError(new Error("Couldn't decrypt"))).toBe(false);
  });

  it("sets up a new key under the profile's id when none is stored", async () => {
    const nodes = new FakeMPCNodes();
    const store = new MemoryStore();
    const enclave = new MPCEnclave(
      { store, expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY },
      nodes,
    );

    const profile = await enclave.resetUserEncryptionProfile();

    expect(enclave.confirmations).toBe(1);
    expect(profile).toMatchObject({ userId, encryptionPasswordStore: "mpc" });
    expect(profile.userEncryptionPublicKey).not.toBe(OLD_PUBLIC_KEY);
    expect(nodes.uploads).toEqual([userId]);
    // Looked up once before the upload and read back once after it, both by the profile's id.
    expect(nodes.downloads).toEqual([userId, userId]);

    // Once the profile holds the new key, the saved key is used without another download.
    const reloaded = new MPCEnclave(
      { store, expectedUserEncryptionPublicKey: profile.userEncryptionPublicKey },
      nodes,
    );
    await reloaded.load();
    const unlocked = await reloaded.getPrivateEncryptionProfile();
    expect(base64Encode(unlocked.keyPair.publicKey)).toBe(profile.userEncryptionPublicKey);
    expect(nodes.downloads).toHaveLength(2);
  });

  it("keeps failing the unlock until the profile holds the new key", async () => {
    const nodes = new FakeMPCNodes();
    const enclave = new MPCEnclave({ expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY }, nodes);
    await enclave.resetUserEncryptionProfile();

    const error = await enclave.getPrivateEncryptionProfile().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EncryptionKeyMismatchError);
    expect(isEncryptionKeyResetError(structuredClone(error))).toBe(true);
  });

  it("returns the key of shares already under the profile's id without uploading again", async () => {
    const nodes = new FakeMPCNodes();
    const first = await new MPCEnclave(
      { expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY },
      nodes,
    ).resetUserEncryptionProfile();

    // A new session, as after a reset that stopped before the profile got the new key.
    const resumed = new MPCEnclave({ expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY }, nodes);
    await expect(resumed.getPrivateEncryptionProfile()).rejects.toBeInstanceOf(
      EncryptionKeyMismatchError,
    );
    const second = await resumed.resetUserEncryptionProfile();

    expect(second.userEncryptionPublicKey).toBe(first.userEncryptionPublicKey);
    expect(nodes.uploads).toEqual([userId]);
  });

  it("does not resume a reset from shares too few to vouch for their password", async () => {
    const nodes = new FakeMPCNodes();
    await new MPCEnclave(
      { expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY },
      nodes,
    ).resetUserEncryptionProfile();
    nodes.verified = false;
    const store = new MemoryStore();

    const resumed = new MPCEnclave(
      { store, expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY },
      nodes,
    );

    await expect(resumed.resetUserEncryptionProfile()).rejects.toThrow(/Too few MPC shares/);
    expect(nodes.uploads).toEqual([userId]);
    expect(await store.get("idOS-user-id")).toBeUndefined();
  });

  it("does not use a new key whose shares can't be read back under the profile's id", async () => {
    const nodes = new FakeMPCNodes();
    nodes.storedUnder = () => "00000000-0000-4000-8000-000000000000";
    const store = new MemoryStore();
    const enclave = new MPCEnclave(
      { store, expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY },
      nodes,
    );

    await expect(enclave.resetUserEncryptionProfile()).rejects.toThrow(
      "The uploaded secret can't be read back under the profile's id (status: not-stored)",
    );
    expect(await store.get("idOS-user-id")).toBeUndefined();
  });

  it("does not upload when the nodes can't tell whether shares are stored", async () => {
    const nodes = new FakeMPCNodes();
    nodes.downloadStatus = "error";
    const enclave = new MPCEnclave({ expectedUserEncryptionPublicKey: OLD_PUBLIC_KEY }, nodes);

    await expect(enclave.resetUserEncryptionProfile()).rejects.toThrow(
      "A secret might be stored at MPC ZK nodes, but can't be obtained",
    );
    expect(nodes.uploads).toEqual([]);
  });

  it("does not reset a key the user types in", async () => {
    const nodes = new FakeMPCNodes();
    const enclave = new MPCEnclave({ encryptionPasswordStore: "user" }, nodes);

    await expect(enclave.resetUserEncryptionProfile()).rejects.toThrow(
      "Only an MPC-stored encryption key can be set up again",
    );
    expect(enclave.confirmations).toBe(0);
    expect(nodes.downloads).toEqual([]);
  });

  it("reads a new profile's shares back under its id before using the key", async () => {
    const nodes = new FakeMPCNodes();
    const enclave = new MPCEnclave({ mode: "new" }, nodes);

    const profile = await enclave.ensureUserEncryptionProfile();

    expect(nodes.uploads).toEqual([userId]);
    expect(nodes.downloads).toEqual([userId]);
    expect(profile.encryptionPasswordStore).toBe("mpc");
  });

  it("fails a new profile whose shares land under another id", async () => {
    const nodes = new FakeMPCNodes();
    nodes.storedUnder = () => "00000000-0000-4000-8000-000000000000";
    const enclave = new MPCEnclave({ mode: "new" }, nodes);

    await expect(enclave.ensureUserEncryptionProfile()).rejects.toThrow(
      "The uploaded secret can't be read back under the profile's id",
    );
  });
});

import type { idOSCredentialListItem } from "@idos-network/client";

import { ENCRYPTION_KEY_NOT_STORED_MESSAGE } from "@idos-network/client";
import { CreatePreliminaryCredentialInputSchema } from "@idos-network/kwil-infra/actions";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type PreparedCredential,
  credentialRecipientWallet,
  derivedUuid,
  restoreCredential,
  scanOwnCredentials,
  verifiableCredentialId,
} from "./credential-restore";

const ISSUER = "issuer-key";

function credential(
  id: string,
  publicNotes: Record<string, unknown>,
  extra: Partial<idOSCredentialListItem> = {},
): idOSCredentialListItem {
  return {
    id,
    user_id: "4b0f2c2e-8f3c-4e57-9c39-2f7d7f3f0a11",
    public_notes: JSON.stringify(publicNotes),
    content_uri: null,
    content_size: null,
    issuer_auth_public_key: ISSUER,
    inserter_type: null,
    inserter_id: null,
    original_id: null,
    ...extra,
  } as idOSCredentialListItem;
}

const PREPARED: PreparedCredential = {
  issuerAuthPublicKey: ISSUER,
  publicNotes: JSON.stringify({ id: "kyc-vc", type: "KYC" }),
  publicNotesSignature: "notes-sig",
  broaderSignature: "broader-sig",
  encryptorPublicKey: "encryptor",
  contentUri: "ipfs://bafybeirestored",
  contentSize: 3,
  contentHash: "hash",
  content: "YWJj",
};

const CREDENTIAL_ID = derivedUuid("credential", PREPARED.contentUri);
const REQUEST_ID = derivedUuid("request", PREPARED.contentUri);

describe("verifiableCredentialId", () => {
  it.each([
    ['{"id":"vc-1"}', "vc-1"],
    ['{"id":""}', undefined],
    ['{"id":7}', undefined],
    ['{"type":"KYC"}', undefined],
    ["null", undefined],
    ["not json", undefined],
  ])("reads %s as %s", (notes, id) => {
    expect(verifiableCredentialId(notes)).toBe(id);
  });
});

describe("derivedUuid", () => {
  it("gives the same valid UUID for the same input, and another for another", () => {
    const id = derivedUuid("credential", "blob://a");

    expect(id).toBe(derivedUuid("credential", "blob://a"));
    expect(id).not.toBe(derivedUuid("request", "blob://a"));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("credentialRecipientWallet", () => {
  it("uses the NEAR public key and other wallets' identifiers", () => {
    expect(
      credentialRecipientWallet({
        walletType: "NEAR",
        walletIdentifier: "a.near",
        walletPublicKey: "ed25519:pk",
      }),
    ).toBe("ed25519:pk");
    expect(credentialRecipientWallet({ walletType: "EVM", walletIdentifier: "0xabc" })).toBe(
      "0xabc",
    );
    expect(() =>
      credentialRecipientWallet({ walletType: "NEAR", walletIdentifier: "a.near" }),
    ).toThrow();
  });
});

function fakeClient(credentials: idOSCredentialListItem[], unreadableIds: string[] = []) {
  const stored = new Map(credentials.map((c) => [c.id, c]));
  const calls: string[] = [];
  const client = {
    calls,
    stored,
    getAllCredentials: vi.fn(async () => [...stored.values()]),
    getCredentialContent: vi.fn(async (id: string) => {
      if (unreadableIds.includes(id)) throw new Error("Couldn't decrypt. {}");
      return "content";
    }),
    getCredentialById: vi.fn(async (id: string) => stored.get(id)),
    removeCredential: vi.fn(async (id: string) => {
      calls.push(`remove:${id}`);
      stored.delete(id);
      return { id };
    }),
    kwilClient: {
      execute: vi.fn(async (params: { name: string; inputs: unknown }) => {
        calls.push(`execute:${params.name}`);
        return "tx";
      }),
    },
    blobGateway: {
      uploadCredentialBlobs: vi.fn(
        async (params: { requestId: string; credentialIds: string[] }) => {
          calls.push(`upload:${params.requestId}`);
          stored.set(CREDENTIAL_ID, credential(CREDENTIAL_ID, JSON.parse(PREPARED.publicNotes)));
          return {};
        },
      ),
    },
  };
  return client as typeof client & Parameters<typeof restoreCredential>[0];
}

describe("scanOwnCredentials", () => {
  it("sorts the profile's own credentials by whether they open", async () => {
    const client = fakeClient(
      [
        credential("a", { id: "a" }),
        credential("b", { id: "b" }),
        credential("copy", { id: "a" }, { original_id: "a" }),
        credential("offline", { id: "c" }),
      ],
      ["b"],
    );
    client.getCredentialContent.mockImplementation(async (id: string) => {
      if (id === "b") throw new Error("Couldn't decrypt. {}");
      if (id === "offline") throw new Error("Failed to fetch");
      return "content";
    });

    const scan = await scanOwnCredentials(client);

    expect(scan.readable.map((c) => c.id)).toEqual(["a"]);
    expect(scan.unreadable.map((c) => c.id)).toEqual(["b"]);
    expect(client.getCredentialContent).not.toHaveBeenCalledWith("copy");
  });

  it("stops when the profile's key itself can't be opened", async () => {
    const client = fakeClient([credential("a", { id: "a" })]);
    client.getCredentialContent.mockRejectedValue(new Error(ENCRYPTION_KEY_NOT_STORED_MESSAGE));

    await expect(scanOwnCredentials(client)).rejects.toThrow(ENCRYPTION_KEY_NOT_STORED_MESSAGE);
  });
});

describe("restoreCredential", () => {
  let oldKyc: idOSCredentialListItem;
  let other: idOSCredentialListItem;

  beforeEach(() => {
    oldKyc = credential("old-kyc", { id: "kyc-vc" });
    other = credential("other", { id: "other-vc" });
  });

  it("deletes the unreadable original before storing the restored one", async () => {
    const client = fakeClient([oldKyc, other]);

    const result = await restoreCredential(client, PREPARED, {
      readable: [],
      unreadable: [oldKyc, other],
    });

    expect(result).toEqual({ restored: true, replacedIds: ["old-kyc"] });
    expect(client.calls).toEqual([
      "remove:old-kyc",
      "execute:create_preliminary_credential",
      `upload:${REQUEST_ID}`,
    ]);
    const [params] = client.kwilClient.execute.mock.calls[0] ?? [];
    expect(params?.inputs).toEqual(
      CreatePreliminaryCredentialInputSchema.parse({
        request_id: REQUEST_ID,
        credential_id: CREDENTIAL_ID,
        issuer_auth_public_key: ISSUER,
        encryptor_public_key: "encryptor",
        content_uri: "ipfs://bafybeirestored",
        content_size: 3,
        content_hash: "hash",
        public_notes: PREPARED.publicNotes,
        public_notes_signature: "notes-sig",
        broader_signature: "broader-sig",
      }),
    );
    expect(client.blobGateway.uploadCredentialBlobs).toHaveBeenCalledWith({
      requestId: REQUEST_ID,
      credentialIds: [CREDENTIAL_ID],
      original: new Uint8Array([97, 98, 99]),
    });
  });

  it("leaves another issuer's credential with the same id alone", async () => {
    const foreign = credential(
      "foreign",
      { id: "kyc-vc" },
      { issuer_auth_public_key: "other-issuer" },
    );
    const client = fakeClient([foreign]);

    const result = await restoreCredential(client, PREPARED, {
      readable: [],
      unreadable: [foreign],
    });

    expect(result.replacedIds).toEqual([]);
    expect(client.removeCredential).not.toHaveBeenCalled();
  });

  it("does nothing when an earlier attempt finished", async () => {
    const client = fakeClient([credential(CREDENTIAL_ID, { id: "kyc-vc" })]);

    const result = await restoreCredential(client, PREPARED, { readable: [], unreadable: [] });

    expect(result).toEqual({ restored: false, replacedIds: [] });
    expect(client.calls).toEqual([]);
  });

  it("does nothing when the profile can already open the same credential", async () => {
    const restored = credential("restored-elsewhere", { id: "kyc-vc" });
    const client = fakeClient([restored]);

    const result = await restoreCredential(client, PREPARED, {
      readable: [restored],
      unreadable: [],
    });

    expect(result.restored).toBe(false);
    expect(client.calls).toEqual([]);
  });

  it("uploads a credential an earlier attempt staged", async () => {
    const client = fakeClient([]);
    client.kwilClient.execute.mockRejectedValueOnce(
      new Error(
        "Kwil transaction 0x1 failed: credential id already in use or reserved in a pending preliminary",
      ),
    );

    const result = await restoreCredential(client, PREPARED, { readable: [], unreadable: [] });

    expect(result.restored).toBe(true);
    expect(client.blobGateway.uploadCredentialBlobs).toHaveBeenCalledOnce();
  });

  it("stops on any other failure to stage it", async () => {
    const client = fakeClient([oldKyc]);
    client.kwilClient.execute.mockRejectedValueOnce(new Error("signature is wrong"));

    await expect(
      restoreCredential(client, PREPARED, { readable: [], unreadable: [oldKyc] }),
    ).rejects.toThrow("signature is wrong");
    expect(client.blobGateway.uploadCredentialBlobs).not.toHaveBeenCalled();
  });

  it("succeeds when the upload finished but its response was lost", async () => {
    const client = fakeClient([]);
    client.blobGateway.uploadCredentialBlobs.mockImplementationOnce(async () => {
      client.stored.set(CREDENTIAL_ID, credential(CREDENTIAL_ID, { id: "kyc-vc" }));
      throw new Error("network");
    });

    expect(
      (await restoreCredential(client, PREPARED, { readable: [], unreadable: [] })).restored,
    ).toBe(true);
  });

  it("fails when the upload did not finish", async () => {
    const client = fakeClient([]);
    client.blobGateway.uploadCredentialBlobs.mockRejectedValueOnce(new Error("network"));

    await expect(
      restoreCredential(client, PREPARED, { readable: [], unreadable: [] }),
    ).rejects.toThrow("network");
  });
});

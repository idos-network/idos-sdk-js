import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createJsonRequest } from "@/test/helpers";
import { signedInCookie } from "@/test/session";

import { action, loader } from "./credential-restore";

const { getUserAsInserter } = vi.hoisted(() => ({ getUserAsInserter: vi.fn() }));

vi.mock("@/core/inserter.server", () => ({ getInserterKwilClient: async () => "inserter" }));
vi.mock("@idos-network/kwil-infra/actions", () => ({ getUserAsInserter }));

const USER_ID = "4b0f2c2e-8f3c-4e57-9c39-2f7d7f3f0a11";
const PROFILE_KEY = Buffer.alloc(32, 2).toString("base64");
const URL_ = "http://localhost/api/credential-restore";
const RELAY = "https://relay.staging.idos.network";

const PREPARED = {
  issuerAuthPublicKey: "issuer",
  publicNotes: '{"id":"vc"}',
  publicNotesSignature: "notes-sig",
  broaderSignature: "broader-sig",
  encryptorPublicKey: "encryptor",
  contentUri: "ipfs://bafybeicontent",
  contentSize: 3,
  contentHash: "hash",
  content: "YWJj",
};

// A stand-in for Relay that answers like the real service.
const relay = vi.fn(async (url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body));
  if (url === `${RELAY}/credential-restore/status`) {
    return Response.json({ restorable: body.userId === USER_ID });
  }
  if (url === `${RELAY}/credential-restore/prepare`) return Response.json(PREPARED);
  return new Response("not found", { status: 404 });
});

function get(cookie?: string) {
  return {
    request: new Request(URL_, { headers: cookie ? { Cookie: cookie } : {} }),
  } as Parameters<typeof loader>[0];
}

function post(body: unknown, cookie?: string) {
  return {
    request: createJsonRequest(URL_, {
      method: "POST",
      body,
      headers: cookie ? { Cookie: cookie } : {},
    }),
  } as Parameters<typeof action>[0];
}

describe("/api/credential-restore", () => {
  beforeEach(() => {
    relay.mockClear();
    vi.stubGlobal("fetch", relay);
    getUserAsInserter.mockReset().mockResolvedValue({
      id: USER_ID,
      recipient_encryption_public_key: PROFILE_KEY,
      encryption_password_store: "mpc",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("needs a wallet sign-in", async () => {
    expect((await loader(get())).status).toBe(401);
    expect((await action(post({ recipientWallet: "0xabc" }))).status).toBe(401);
    expect(relay).not.toHaveBeenCalled();
  });

  it("asks Relay whether a credential can be restored, with the API key", async () => {
    const response = await loader(get(await signedInCookie(USER_ID, ["0xabc"])));

    expect(await response.json()).toEqual({ restorable: true });
    const [url, init] = relay.mock.calls[0] ?? [];
    expect(url).toBe(`${RELAY}/credential-restore/status`);
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test_relay_api_key");
    expect(JSON.parse(String(init?.body))).toEqual({ userId: USER_ID });
  });

  it("reports a Relay failure as unavailable", async () => {
    relay.mockResolvedValueOnce(new Response("oops", { status: 500 }));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await loader(get(await signedInCookie(USER_ID, ["0xabc"])));

    expect(response.status).toBe(502);
  });

  it("prepares the credential for the profile's key from the network", async () => {
    const cookie = await signedInCookie(USER_ID, ["0xAbC", "pubkey"]);

    const response = await action(post({ recipientWallet: "0xabc" }, cookie));

    expect(await response.json()).toEqual(PREPARED);
    expect(getUserAsInserter).toHaveBeenCalledWith("inserter", { id: USER_ID });
    const [url, init] = relay.mock.calls[0] ?? [];
    expect(url).toBe(`${RELAY}/credential-restore/prepare`);
    expect(JSON.parse(String(init?.body))).toEqual({
      userId: USER_ID,
      recipientEncryptionPublicKey: PROFILE_KEY,
      recipientWallet: "0xabc",
    });
  });

  it("refuses a wallet that is not in the signed-in profile", async () => {
    const cookie = await signedInCookie(USER_ID, ["0xabc"]);

    const other = await action(post({ recipientWallet: "0xdef" }, cookie));
    // Only EVM addresses ignore letter case.
    const otherCase = await action(
      post({ recipientWallet: "Pubkey" }, await signedInCookie(USER_ID, ["pubkey"])),
    );

    expect(other.status).toBe(403);
    expect(otherCase.status).toBe(403);
    expect(relay).not.toHaveBeenCalled();
  });

  it("refuses what Relay prepared if it is incomplete", async () => {
    relay.mockResolvedValueOnce(Response.json({ ...PREPARED, content: "" }));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await action(
      post({ recipientWallet: "0xabc" }, await signedInCookie(USER_ID, ["0xabc"])),
    );

    expect(response.status).toBe(502);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  completeWalletSignIn,
  composeSignInMessage,
  requestWalletSignIn,
} from "./wallet-sign-in.server";

const { calls, viewResults } = vi.hoisted(() => ({
  calls: [] as { name: string; cookie?: string; sender: string; signatureType: string }[],
  viewResults: new Map<string, unknown>(),
}));

vi.mock("@idos-network/kwil-js", () => ({
  KwilSigner: class {
    constructor(
      public signer: unknown,
      public identifier: string,
      public signatureType: string,
    ) {}
  },
  NodeKwil: class {
    async call(
      body: { name: string; cookie?: string },
      signer: { identifier: string; signatureType: string },
    ) {
      calls.push({
        name: body.name,
        cookie: body.cookie,
        sender: signer.identifier,
        signatureType: signer.signatureType,
      });
      return { status: 200, data: { result: viewResults.get(body.name) } };
    }
  },
}));

const NODE = "https://nodes.staging.idos.network";
const USER_ID = "4b0f2c2e-8f3c-4e57-9c39-2f7d7f3f0a11";

const AUTH_INFO = {
  nonce: "n1",
  statement: "Trust me",
  issue_at: "2026-12-16T10:00:00Z",
  expiration_time: "2026-12-16T10:01:00Z",
  chain_id: "idos-staging",
  domain: NODE,
  version: "1",
  uri: `${NODE}/rpc/v1`,
};

function rpcResponse(result: unknown, headers: HeadersInit = {}) {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("composeSignInMessage", () => {
  it("matches the gateway's message format", () => {
    expect(composeSignInMessage(AUTH_INFO)).toBe(
      `${NODE} wants you to sign in with your account:\n\n` +
        "Trust me\n\n" +
        `URI: ${NODE}/rpc/v1\n` +
        "Version: 1\n" +
        "Chain ID: idos-staging\n" +
        "Nonce: n1\n" +
        "Issue At: 2026-12-16T10:00:00Z\n" +
        "Expiration Time: 2026-12-16T10:01:00Z\n",
    );
  });

  it("leaves out an empty statement and adds an origin when there is one", () => {
    const message = composeSignInMessage({ ...AUTH_INFO, statement: "", origin: "https://a.b" });
    expect(message).toContain("account:\n\n\nURI:");
    expect(message).toContain(
      "URI: https://nodes.staging.idos.network/rpc/v1\nOrigin: https://a.b\n",
    );
  });
});

describe("wallet sign-in", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    calls.length = 0;
    viewResults.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the gateway for a challenge", async () => {
    fetchMock.mockResolvedValue(rpcResponse(AUTH_INFO));

    const challenge = await requestWalletSignIn(NODE);

    expect(challenge).toEqual({ nonce: "n1", message: composeSignInMessage(AUTH_INFO) });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${NODE}/rpc/v1`);
    expect(JSON.parse(init.body)).toMatchObject({ method: "kgw.authn_param" });
  });

  it.each([
    ["domain", { domain: "https://attacker.example" }],
    ["URI", { uri: "https://attacker.example/rpc/v1" }],
  ])("refuses a challenge for another gateway's %s", async (_label, change) => {
    fetchMock.mockResolvedValue(rpcResponse({ ...AUTH_INFO, ...change }));

    await expect(requestWalletSignIn(NODE)).rejects.toThrow(/another gateway/);
  });

  it("reports a gateway error", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { message: "nope" } })),
    );

    await expect(requestWalletSignIn(NODE)).rejects.toThrow("kgw.authn_param failed: nope");
  });

  it("completes the sign-in and reads the profile with the gateway session", async () => {
    fetchMock.mockResolvedValue(
      rpcResponse({}, { "Set-Cookie": "kgw_session=abc; Path=/; HttpOnly" }),
    );
    viewResults.set("get_user", [
      { id: USER_ID, recipient_encryption_public_key: "key", encryption_password_store: "mpc" },
    ]);
    viewResults.set("get_wallets", [
      { address: "0xabc", public_key: null, wallet_type: "EVM" },
      { address: "near.testnet", public_key: "ed25519:pk", wallet_type: "NEAR" },
    ]);

    const profile = await completeWalletSignIn(NODE, "n1", {
      sender: "ab12",
      signature: "c2ln",
      signatureType: "secp256k1_ep",
    });

    expect(profile).toEqual({
      userId: USER_ID,
      recipientEncryptionPublicKey: "key",
      encryptionPasswordStore: "mpc",
      walletIdentifiers: ["0xabc", "near.testnet", "ed25519:pk"],
    });
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(JSON.parse(init.body)).toMatchObject({
      method: "kgw.authn",
      params: { nonce: "n1", sender: "ab12", signature: { sig: "c2ln", type: "secp256k1_ep" } },
    });
    expect(calls).toEqual([
      {
        name: "get_user",
        cookie: "kgw_session=abc",
        sender: "ab12",
        signatureType: "secp256k1_ep",
      },
      {
        name: "get_wallets",
        cookie: "kgw_session=abc",
        sender: "ab12",
        signatureType: "secp256k1_ep",
      },
    ]);
  });

  it("fails when the gateway starts no session", async () => {
    fetchMock.mockResolvedValue(rpcResponse({}));

    await expect(
      completeWalletSignIn(NODE, "n1", { sender: "ab", signature: "c2ln", signatureType: "x" }),
    ).rejects.toThrow(/did not start a session/);
  });

  it("fails when the wallet has no profile", async () => {
    fetchMock.mockResolvedValue(rpcResponse({}, { "Set-Cookie": "kgw_session=abc" }));
    viewResults.set("get_user", []);

    await expect(
      completeWalletSignIn(NODE, "n1", { sender: "ab", signature: "c2ln", signatureType: "x" }),
    ).rejects.toThrow(/no idOS profile/);
  });
});

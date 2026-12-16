import { beforeEach, describe, expect, it, vi } from "vitest";

import { createJsonRequest } from "@/test/helpers";
import { readSession, sessionCookie, signedInCookie } from "@/test/session";

import { action, loader } from "./wallet-sign-in";

const { requestWalletSignIn, completeWalletSignIn } = vi.hoisted(() => ({
  requestWalletSignIn: vi.fn(),
  completeWalletSignIn: vi.fn(),
}));

vi.mock("@/core/wallet-sign-in.server", () => ({ requestWalletSignIn, completeWalletSignIn }));

const USER_ID = "4b0f2c2e-8f3c-4e57-9c39-2f7d7f3f0a11";
const URL_ = "http://localhost/api/wallet-sign-in";
const SIGNATURE = { sender: "ab12", signature: "c2ln", signatureType: "secp256k1_ep" };

function post(body: unknown, cookie?: string) {
  return {
    request: createJsonRequest(URL_, {
      method: "POST",
      body,
      headers: cookie ? { Cookie: cookie } : {},
    }),
  } as Parameters<typeof action>[0];
}

describe("/api/wallet-sign-in", () => {
  beforeEach(() => {
    requestWalletSignIn.mockReset();
    completeWalletSignIn.mockReset();
  });

  it("returns the message to sign and keeps its nonce in the session", async () => {
    requestWalletSignIn.mockResolvedValue({ nonce: "n1", message: "sign this" });

    const response = await loader({ request: new Request(URL_) } as Parameters<typeof loader>[0]);

    expect(await response.json()).toEqual({ message: "sign this" });
    expect(requestWalletSignIn).toHaveBeenCalledWith("https://nodes.staging.idos.network");
    expect((await readSession(response)).get("signInNonce")).toBe("n1");
  });

  it("reports a gateway failure without a stack trace", async () => {
    requestWalletSignIn.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await loader({ request: new Request(URL_) } as Parameters<typeof loader>[0]);

    expect(response.status).toBe(502);
  });

  it("signs in with the session's nonce and remembers the profile", async () => {
    completeWalletSignIn.mockResolvedValue({
      userId: USER_ID,
      recipientEncryptionPublicKey: "key",
      encryptionPasswordStore: "mpc",
      walletIdentifiers: ["0xabc"],
    });

    const response = await action(post(SIGNATURE, await sessionCookie({ signInNonce: "n1" })));

    expect(response.status).toBe(200);
    expect(completeWalletSignIn).toHaveBeenCalledWith(
      "https://nodes.staging.idos.network",
      "n1",
      SIGNATURE,
    );
    const session = await readSession(response);
    expect(session.get("signedInUserId")).toBe(USER_ID);
    expect(session.get("signedInWalletIdentifiers")).toEqual(["0xabc"]);
    expect(session.get("signedInAt")).toEqual(expect.any(Number));
    expect(session.get("signInNonce")).toBeUndefined();
  });

  it("refuses a sign-in that was not started", async () => {
    const response = await action(post(SIGNATURE));

    expect(response.status).toBe(400);
    expect(completeWalletSignIn).not.toHaveBeenCalled();
  });

  it("drops the nonce and any earlier sign-in when the signature is refused", async () => {
    completeWalletSignIn.mockRejectedValue(new Error("bad signature"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const cookie = await sessionCookie({
      signInNonce: "n1",
      signedInUserId: USER_ID,
      signedInWalletIdentifiers: ["0xabc"],
      signedInAt: Date.now(),
    });

    const response = await action(post(SIGNATURE, cookie));

    expect(response.status).toBe(401);
    const session = await readSession(response);
    expect(session.get("signInNonce")).toBeUndefined();
    expect(session.get("signedInUserId")).toBeUndefined();
  });

  it("refuses malformed sign-in data", async () => {
    const cookie = await signedInCookie(USER_ID, ["0xabc"]);

    expect((await action(post({ ...SIGNATURE, sender: "zz12" }, cookie))).status).toBe(400);
    expect((await action(post(null, cookie))).status).toBe(400);
  });

  it("refuses other methods", async () => {
    const request = new Request(URL_, { method: "PUT" });
    expect((await action({ request } as Parameters<typeof action>[0])).status).toBe(405);
  });
});

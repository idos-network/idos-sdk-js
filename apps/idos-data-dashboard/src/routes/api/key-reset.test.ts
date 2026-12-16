import { beforeEach, describe, expect, it, vi } from "vitest";

import { SIGN_IN_MAX_AGE_MS } from "@/core/sessions.server";
import { createJsonRequest } from "@/test/helpers";
import { signedInCookie } from "@/test/session";

import { action, loader } from "./key-reset";

const { allowlist, getUserAsInserter, updateUserPubKeyAsInserter } = vi.hoisted(() => ({
  allowlist: new Set<string>(),
  getUserAsInserter: vi.fn(),
  updateUserPubKeyAsInserter: vi.fn(),
}));

// The allowance as the database keeps it: used up only when the reset succeeds.
vi.mock("@/core/key-reset-allowlist.server", () => ({
  isKeyResetAllowed: async (userId: string) => allowlist.has(userId),
  spendKeyResetAllowance: async (userId: string, reset: () => Promise<void>) => {
    if (!allowlist.has(userId)) return false;
    await reset();
    allowlist.delete(userId);
    return true;
  },
}));
vi.mock("@/core/inserter.server", () => ({ getInserterKwilClient: async () => "inserter" }));
vi.mock("@idos-network/kwil-infra/actions", () => ({
  getUserAsInserter,
  updateUserPubKeyAsInserter,
}));

const USER_ID = "4b0f2c2e-8f3c-4e57-9c39-2f7d7f3f0a11";
const OLD_KEY = Buffer.alloc(32, 1).toString("base64");
const NEW_KEY = Buffer.alloc(32, 2).toString("base64");
const URL_ = "http://localhost/api/key-reset";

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

describe("/api/key-reset", () => {
  let user: {
    id: string;
    recipient_encryption_public_key: string;
    encryption_password_store: string;
  };

  beforeEach(() => {
    allowlist.clear();
    allowlist.add(USER_ID);
    user = {
      id: USER_ID,
      recipient_encryption_public_key: OLD_KEY,
      encryption_password_store: "mpc",
    };
    getUserAsInserter.mockReset().mockImplementation(async () => ({ ...user }));
    updateUserPubKeyAsInserter.mockReset().mockImplementation(async (_client, params) => {
      user.recipient_encryption_public_key = params.recipient_encryption_public_key;
    });
  });

  it("needs a wallet sign-in", async () => {
    expect((await loader(get())).status).toBe(401);
    expect((await action(post({ recipientEncryptionPublicKey: NEW_KEY }))).status).toBe(401);
  });

  it("does not accept a sign-in that is too old", async () => {
    const cookie = await signedInCookie(USER_ID, ["0xabc"], Date.now() - SIGN_IN_MAX_AGE_MS - 1);
    expect((await loader(get(cookie))).status).toBe(401);
  });

  it("tells whether the signed-in profile may reset its key", async () => {
    expect(await (await loader(get(await signedInCookie(USER_ID, ["0xabc"])))).json()).toEqual({
      allowed: true,
    });

    allowlist.clear();
    expect(await (await loader(get(await signedInCookie(USER_ID, ["0xabc"])))).json()).toEqual({
      allowed: false,
    });
  });

  it("writes the new key as inserter, once", async () => {
    const cookie = await signedInCookie(USER_ID, ["0xabc"]);

    const response = await action(post({ recipientEncryptionPublicKey: NEW_KEY }, cookie));

    expect(response.status).toBe(200);
    expect(updateUserPubKeyAsInserter).toHaveBeenCalledWith("inserter", {
      id: USER_ID,
      recipient_encryption_public_key: NEW_KEY,
      encryption_password_store: "mpc",
    });
    expect(allowlist.has(USER_ID)).toBe(false);

    const another = Buffer.alloc(32, 3).toString("base64");
    const again = await action(post({ recipientEncryptionPublicKey: another }, cookie));
    expect(again.status).toBe(403);
    expect(user.recipient_encryption_public_key).toBe(NEW_KEY);
  });

  it("keeps the allowance when writing the key fails, so the next attempt can finish", async () => {
    const cookie = await signedInCookie(USER_ID, ["0xabc"]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    // The transaction lands, but the wait for it times out.
    updateUserPubKeyAsInserter.mockImplementationOnce(async (_client, params) => {
      user.recipient_encryption_public_key = params.recipient_encryption_public_key;
      throw new Error("timed out");
    });

    const failed = await action(post({ recipientEncryptionPublicKey: NEW_KEY }, cookie));
    expect(failed.status).toBe(500);
    expect(allowlist.has(USER_ID)).toBe(true);

    const retried = await action(post({ recipientEncryptionPublicKey: NEW_KEY }, cookie));
    expect(retried.status).toBe(200);
    expect(updateUserPubKeyAsInserter).toHaveBeenCalledTimes(1);
    expect(allowlist.has(USER_ID)).toBe(false);
  });

  it("only resets an MPC-stored key", async () => {
    user.encryption_password_store = "user";
    const cookie = await signedInCookie(USER_ID, ["0xabc"]);

    const response = await action(post({ recipientEncryptionPublicKey: NEW_KEY }, cookie));

    expect(response.status).toBe(409);
    expect(updateUserPubKeyAsInserter).not.toHaveBeenCalled();
    expect(allowlist.has(USER_ID)).toBe(true);
  });

  it.each([
    ["not base64", "not a key!"],
    ["the wrong length", Buffer.alloc(31).toString("base64")],
    ["missing", undefined],
  ])("refuses a key that is %s", async (_label, key) => {
    const cookie = await signedInCookie(USER_ID, ["0xabc"]);

    const response = await action(post({ recipientEncryptionPublicKey: key }, cookie));

    expect(response.status).toBe(400);
    expect(updateUserPubKeyAsInserter).not.toHaveBeenCalled();
  });
});

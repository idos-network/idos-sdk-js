// @vitest-environment node
// Node, not jsdom: ethers rejects Node Buffers as bytes under the jsdom globals.
import { ChainControllerApi } from "@partisiablockchain/blockchain-api-transaction-client";
import { ethers } from "ethers";
import nacl from "tweetnacl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Client } from "./client";
import type { Sharing } from "./types";

// cspell:disable-next-line
const CONTRACT = "02aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const SIGNER = "0x0000000000000000000000000000000000000001";
const SHARE_ID = "11111111-1111-4111-8111-111111111111";

const NODES = Array.from({ length: 6 }, (_, index) => ({
  address: `00${String(index + 1).repeat(40)}`,
  endpoint: `https://node${index}.test:8400`,
}));
// The same places the enclave retires in production: the third and the fifth node.
const RETIRED = [NODES[2], NODES[4]];

/** Contract state as the reader serves it: the node list, then fields the client ignores. */
function serializedState(): string {
  const parts: Buffer[] = [];
  const count = Buffer.alloc(4);
  count.writeUInt32LE(NODES.length);
  parts.push(count);
  for (const node of NODES) {
    const endpoint = Buffer.from(node.endpoint, "utf8");
    const length = Buffer.alloc(4);
    length.writeUInt32LE(endpoint.length);
    parts.push(Buffer.from(node.address, "hex"), length, endpoint);
  }
  parts.push(Buffer.alloc(21));
  return Buffer.concat(parts).toString("base64");
}

/** Engines keyed by endpoint: what they store, whether they answer, and the calls they got. */
const engines = new Map<
  string,
  { stored?: string; down: boolean; altered: boolean; calls: string[]; keyPair: nacl.BoxKeyPair }
>();

function engineAt(endpoint: string) {
  const engine = engines.get(endpoint);
  if (!engine) throw new Error(`No engine at ${endpoint}`);
  return engine;
}

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? "" : JSON.stringify(body), { status });
}

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = input.toString();
  const engine = engineAt(new URL(url).origin);
  const method = init?.method ?? "GET";
  engine.calls.push(method);
  if (engine.down) throw new TypeError("fetch failed");

  const body = JSON.parse(String(init?.body ?? "null"));
  if (method === "PUT") {
    if (engine.stored !== undefined) return json(409);
    engine.stored = (body as Sharing).share_data;
    return json(201);
  }
  if (method === "POST") {
    if (engine.stored === undefined) return json(404);
    const nonce = nacl.randomBytes(nacl.box.nonceLength);
    const recipient = ethers.getBytes(body.public_key);
    const share = ethers.getBytes(engine.stored).slice();
    // The first 32 bytes are blinding; change the share itself.
    if (engine.altered) share[32] ^= 0xff;
    const encrypted = nacl.box(share, nonce, recipient, engine.keyPair.secretKey);
    return json(200, {
      encrypted_share: ethers.hexlify(encrypted),
      public_key: ethers.hexlify(engine.keyPair.publicKey),
      nonce: ethers.hexlify(nonce),
    });
  }
  if (method === "PATCH") return json(200);
  return json(405);
}

function newClient(retiredNodes: readonly string[] = RETIRED.map((node) => node.address)) {
  return new Client("https://reader.test", CONTRACT, 2, 6, 3, "EVM", SIGNER, undefined, {
    retiredNodes,
  });
}

async function upload(client: Client, secret: string) {
  const blindedShares = client.getBlindedShares(Buffer.from(secret));
  const request = client.uploadRequest(blindedShares);
  const result = await client.uploadSecret(SHARE_ID, request, "0xsignature", blindedShares);
  return { result, request };
}

async function download(client: Client) {
  const keyPair = nacl.box.keyPair();
  return client.downloadSecret(
    SHARE_ID,
    client.downloadRequest(keyPair.publicKey),
    "0xsignature",
    keyPair.secretKey,
  );
}

function callsTo(node: (typeof NODES)[number]) {
  return engineAt(node.endpoint).calls;
}

beforeEach(() => {
  engines.clear();
  for (const node of NODES) {
    engines.set(node.endpoint, {
      down: false,
      altered: false,
      calls: [],
      keyPair: nacl.box.keyPair(),
    });
  }
  vi.spyOn(ChainControllerApi.prototype, "getContract").mockResolvedValue({
    serializedContract: serializedState(),
  } as Awaited<ReturnType<ChainControllerApi["getContract"]>>);
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Client with retired nodes", () => {
  it("uploads to the active nodes only, but commits to a share for every node", async () => {
    const { result, request } = await upload(newClient(), "password");

    expect(result.status).toBe("success");
    // The contract wants one commitment per node in its list, retired ones included.
    expect(request.share_commitments).toHaveLength(6);
    for (const node of RETIRED) expect(callsTo(node)).toEqual([]);
    for (const node of NODES.filter((node) => !RETIRED.includes(node))) {
      expect(callsTo(node)).toEqual(["PUT"]);
    }
  });

  it("rebuilds the secret from the active nodes without asking the retired ones", async () => {
    await upload(newClient(), "password");

    const { status, secret, verified } = await download(newClient());

    expect(status).toBe("ok");
    expect(secret?.toString()).toBe("password");
    // Four shares on a degree-2 polynomial: one more than needed, so they vouch for the secret.
    expect(verified).toBe(true);
    for (const node of RETIRED) expect(callsTo(node)).toEqual([]);
  });

  it("rebuilds a secret uploaded to all six nodes before two were retired", async () => {
    await upload(newClient([]), "password");

    const { status, secret } = await download(newClient());

    expect(status).toBe("ok");
    expect(secret?.toString()).toBe("password");
  });

  it("rebuilds the secret when one active node is down", async () => {
    await upload(newClient(), "password");
    engineAt(NODES[0].endpoint).down = true;

    const { status, secret, verified } = await download(newClient());

    expect(status).toBe("ok");
    expect(secret?.toString()).toBe("password");
    // Three shares fit a degree-2 polynomial whatever they hold, so the caller must check it.
    expect(verified).toBe(false);
  });

  it("refuses a secret when one of four shares was altered", async () => {
    await upload(newClient(), "password");
    engineAt(NODES[0].endpoint).altered = true;

    const { status, secret } = await download(newClient());

    expect(status).toBe("error");
    expect(secret).toBeUndefined();
  });

  it("marks a secret rebuilt from three shares as unverified, since an altered one fits", async () => {
    await upload(newClient(), "password");
    engineAt(NODES[0].endpoint).down = true;
    engineAt(NODES[1].endpoint).altered = true;

    const { status, secret, verified } = await download(newClient());

    expect(status).toBe("ok");
    expect(secret?.toString()).not.toBe("password");
    expect(verified).toBe(false);
  });

  it("fails when two active nodes are down", async () => {
    await upload(newClient(), "password");
    engineAt(NODES[0].endpoint).down = true;
    engineAt(NODES[1].endpoint).down = true;

    const { status, secret } = await download(newClient());

    expect(status).toBe("error");
    expect(secret).toBeUndefined();
  });

  it("reports a secret as not stored when every active node answers 404", async () => {
    const { status } = await download(newClient());

    expect(status).toBe("not-stored");
  });

  it("matches retired addresses with a 0x prefix or in upper case", async () => {
    const client = newClient([`0x${RETIRED[0].address}`, RETIRED[1].address.toUpperCase()]);

    await upload(client, "password");

    for (const node of RETIRED) expect(callsTo(node)).toEqual([]);
  });

  it("refuses a retired address that is not in the contract", async () => {
    await expect(upload(newClient([`00${"f".repeat(40)}`]), "password")).rejects.toThrow(
      "Retired MPC nodes are not in the contract",
    );
    for (const node of NODES) expect(callsTo(node)).toEqual([]);
  });

  it("refuses to retire so many nodes that a secret could not be rebuilt", async () => {
    const tooMany = NODES.slice(0, 4).map((node) => node.address);

    await expect(upload(newClient(tooMany), "password")).rejects.toThrow(
      "Only 2 MPC nodes are active, but 3 are needed",
    );
  });

  it("skips retired nodes when adding and removing addresses", async () => {
    const client = newClient();
    const message = { recovering_address: "eip712:x", timestamp: 0 };

    await expect(
      client.addAddress(SHARE_ID, { ...message, address_to_add: "eip712:y" }, "0xsignature"),
    ).resolves.toBe("success");
    await expect(
      client.removeAddress(SHARE_ID, { ...message, address_to_remove: "eip712:y" }, "0xsignature"),
    ).resolves.toBe("success");
    for (const node of RETIRED) expect(callsTo(node)).toEqual([]);
  });
});

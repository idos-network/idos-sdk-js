import { describe, expect, it } from "vitest";

import { ALLOWED_NODE_URLS, ALLOWED_RELAY_URLS, assertAllowedUrl } from "./config.server";

describe("assertAllowedUrl", () => {
  it.each([...ALLOWED_NODE_URLS, ...ALLOWED_NODE_URLS.map((u) => `${u}/`)])(
    "accepts %s and returns its origin",
    (url) => {
      expect(assertAllowedUrl("X", url, ALLOWED_NODE_URLS, false)).toBe(url.replace(/\/$/, ""));
    },
  );

  it("normalizes letter case to the allowed origin", () => {
    expect(assertAllowedUrl("X", "HTTPS://Nodes.IDOS.network", ALLOWED_NODE_URLS, false)).toBe(
      "https://nodes.idos.network",
    );
  });

  it.each([
    "https://attacker.example",
    "http://nodes.idos.network",
    "https://nodes.idos.network:8443",
    "https://nodes.idos.network.attacker.example",
    "https://nodes.idos.network@attacker.example",
    "https://user:pass@nodes.idos.network",
    "https://nodes.idos.network/proxy",
    "https://nodes.idos.network/?to=attacker",
    "https://relay.idos.network",
    "not a url",
    undefined,
  ])("refuses %s", (url) => {
    expect(() => assertAllowedUrl("X", url, ALLOWED_NODE_URLS, false)).toThrow(/X/);
  });

  it("accepts a loopback URL only when allowed", () => {
    expect(assertAllowedUrl("X", "http://localhost:8484", ALLOWED_NODE_URLS, true)).toBe(
      "http://localhost:8484",
    );
    expect(() => assertAllowedUrl("X", "http://localhost:8484", ALLOWED_NODE_URLS, false)).toThrow(
      /not allowed/,
    );
  });

  it("does not let a loopback exception widen to other hosts", () => {
    expect(() =>
      assertAllowedUrl("X", "https://attacker.example", ALLOWED_NODE_URLS, true),
    ).toThrow(/not allowed/);
  });
});

describe("relay URLs", () => {
  it.each(ALLOWED_RELAY_URLS)("accepts %s", (url) => {
    expect(assertAllowedUrl("RELAY_URL", url, ALLOWED_RELAY_URLS, false)).toBe(url);
  });

  it("refuses a node URL as the relay", () => {
    expect(() =>
      assertAllowedUrl("RELAY_URL", "https://nodes.idos.network", ALLOWED_RELAY_URLS, false),
    ).toThrow(/RELAY_URL/);
  });
});

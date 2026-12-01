import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import * as loader from "./loader";
import { BASE_PUBLIC_URL, defaultDocumentLoader, IDOS_PUBLIC_URL } from "./loader";

/*
 * Both public URLs serve the files in `assets/` under their own names: GitHub Pages publishes
 * `assets/` at BASE_PUBLIC_URL, and IDOS_PUBLIC_URL serves `<file>` as `BASE_PUBLIC_URL<file>`.
 * Issued credentials name these URLs, so they never change.
 */

const assets = new URL("../../assets/", import.meta.url);

const idosContextUrls = Object.entries(loader)
  .filter(([name]) => name.startsWith("CONTEXT_IDOS_"))
  .map(([, url]) => url as string);

describe("document loader", () => {
  it("keeps the public URLs", () => {
    expect(BASE_PUBLIC_URL).toBe("https://idos-network.github.io/idos-sdk-js/credentials/");
    expect(IDOS_PUBLIC_URL).toBe("https://vocab.idos.network/credentials/");
  });

  it("names every idOS context under one of the public URLs", () => {
    for (const url of idosContextUrls) {
      expect([BASE_PUBLIC_URL, IDOS_PUBLIC_URL].some((base) => url.startsWith(base))).toBe(true);
    }
  });

  it.each(idosContextUrls)("loads %s as the asset of the same name", async (url) => {
    const file = url.slice(url.lastIndexOf("/") + 1);
    const asset = JSON.parse(readFileSync(new URL(file, assets), "utf8"));

    const { document } = await defaultDocumentLoader(url);

    expect(document).toEqual(asset);
  });
});

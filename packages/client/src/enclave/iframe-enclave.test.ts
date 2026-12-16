// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import { IframeEnclave } from "./iframe-enclave";

describe("IframeEnclave", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("rejects reset without asking the iframe to wipe storage", async () => {
    document.body.innerHTML = '<div id="enclave"></div>';
    const enclave = new IframeEnclave({
      container: "#enclave",
      url: "https://enclave.example",
    });
    const iframe = (enclave as unknown as { iframe: HTMLIFrameElement }).iframe;
    const postMessage = vi.fn();
    Object.defineProperty(iframe, "contentWindow", { value: { postMessage } });

    await expect(enclave.reset()).rejects.toThrow("Embedding pages cannot reset enclave storage");
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("asks the iframe to forget this origin", async () => {
    document.body.innerHTML = '<div id="enclave"></div>';
    const enclave = new IframeEnclave({
      container: "#enclave",
      url: "https://enclave.example",
    });
    const iframe = (enclave as unknown as { iframe: HTMLIFrameElement }).iframe;
    const postMessage = vi.fn((_message: unknown, _origin: string, [port]: MessagePort[]) =>
      port.postMessage({ result: undefined }),
    );
    Object.defineProperty(iframe, "contentWindow", { value: { postMessage } });

    await expect(enclave.forgetParentOrigin()).resolves.toBeUndefined();
    expect(postMessage).toHaveBeenCalledOnce();
    expect(postMessage.mock.calls[0][0]).toEqual({ method: "forgetParentOrigin", data: [] });
  });

  it("shows the enclave while a key reset waits for the user and hides it after", async () => {
    document.body.innerHTML = '<div id="enclave"></div>';
    const container = document.querySelector("#enclave") as HTMLDivElement;
    const enclave = new IframeEnclave({
      container: "#enclave",
      url: "https://enclave.example",
    });
    const iframe = (enclave as unknown as { iframe: HTMLIFrameElement }).iframe;
    container.appendChild(iframe);
    const profile = {
      userId: "9f51b3b2-4cbe-4c2b-8ea3-0b0c1b2f1a11",
      userEncryptionPublicKey: "new-public-key",
      encryptionPasswordStore: "mpc",
    };
    let visibleDuringRequest = false;
    const postMessage = vi.fn((_message: unknown, _origin: string, [port]: MessagePort[]) => {
      visibleDuringRequest = container.classList.contains("visible");
      port.postMessage({ result: profile });
    });
    Object.defineProperty(iframe, "contentWindow", { value: { postMessage } });

    await expect(enclave.resetUserEncryptionProfile()).resolves.toEqual(profile);
    expect(postMessage.mock.calls[0][0]).toEqual({
      method: "resetUserEncryptionProfile",
      data: [],
    });
    expect(visibleDuringRequest).toBe(true);
    expect(container.classList.contains("visible")).toBe(false);
  });
});

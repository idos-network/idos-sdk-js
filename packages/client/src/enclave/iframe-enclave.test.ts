// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import { IframeEnclave } from "./iframe-enclave";

describe("IframeEnclave", () => {
  afterEach(() => {
    vi.useRealTimers();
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

  it.each([
    ["forgetParentOrigin", (enclave: IframeEnclave) => enclave.forgetParentOrigin()],
    ["reconfigure", (enclave: IframeEnclave) => enclave.reconfigure()],
  ])("rejects %s when the iframe never answers", async (_method, request) => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="enclave"></div>';
    const enclave = new IframeEnclave({
      container: "#enclave",
      url: "https://enclave.example",
    });
    const iframe = (enclave as unknown as { iframe: HTMLIFrameElement }).iframe;
    Object.defineProperty(iframe, "contentWindow", { value: { postMessage: vi.fn() } });

    const result = expect(request(enclave)).rejects.toThrow(/did not answer/);
    await vi.advanceTimersByTimeAsync(10_000);
    await result;
  });

  it("rejects forgetParentOrigin when the iframe is detached", async () => {
    document.body.innerHTML = '<div id="enclave"></div>';
    const enclave = new IframeEnclave({
      container: "#enclave",
      url: "https://enclave.example",
    });

    await expect(enclave.forgetParentOrigin()).rejects.toThrow(TypeError);
  });

  it("keeps waiting for a decrypt, which can need the user to unlock the key", async () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="enclave"></div>';
    const enclave = new IframeEnclave({
      container: "#enclave",
      url: "https://enclave.example",
    });
    const iframe = (enclave as unknown as { iframe: HTMLIFrameElement }).iframe;
    let replyPort: MessagePort | undefined;
    const postMessage = vi.fn((_message: unknown, _origin: string, [port]: MessagePort[]) => {
      replyPort = port;
    });
    Object.defineProperty(iframe, "contentWindow", { value: { postMessage } });

    const settled = vi.fn();
    const decrypted = enclave.decrypt(new Uint8Array([1]), new Uint8Array([2]));
    decrypted.then(settled, settled);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(settled).not.toHaveBeenCalled();

    replyPort?.postMessage({ result: "plaintext" });
    await expect(decrypted).resolves.toBe("plaintext");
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
});

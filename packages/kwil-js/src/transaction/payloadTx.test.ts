import { describe, expect, it, vi } from "vitest";

import { PayloadType } from "../core/enums";
import { SignatureType } from "../core/signature";
import { NodeKwil } from "../index";
import { PayloadTx } from "./payloadTx";

describe("PayloadTx.buildTx", () => {
  // IDOS-114: a tx signed with an empty chain ID is bound to no network.
  it("rejects an empty chainId before any network call or signature", async () => {
    const kwil = new NodeKwil({ kwilProvider: "does not matter", chainId: "" });
    const getAccount = vi.spyOn(kwil, "getAccount");
    const signer = vi.fn(async (_message: Uint8Array) => new Uint8Array(65));

    const tx = PayloadTx.createTx(kwil, {
      payload: { to: { identifier: "00", key_type: "secp256k1" }, amount: "1" },
      payloadType: PayloadType.TRANSFER,
      signer,
      identifier: new Uint8Array(20),
      signatureType: SignatureType.SECP256K1_PERSONAL,
      chainId: "",
      description: "",
    });

    await expect(tx.buildTx()).rejects.toThrow("chainId is required to build a transaction.");
    expect(getAccount).not.toHaveBeenCalled();
    expect(signer).not.toHaveBeenCalled();
  });
});

import { WALLET_TYPES, type WalletType } from "@idos-network/kwil-infra/actions";
import {
  ChainControllerApi,
  Configuration,
} from "@partisiablockchain/blockchain-api-transaction-client";
import { ethers, type TypedDataDomain } from "ethers";
import { EngineClient } from "./engine-client";
import { deserializeState } from "./generated/IdosContract";
import { getRandomBytes, ShamirFactory } from "./secretsharing/shamir-secret-shares";
import {
  ADD_ADDRESS_TYPES,
  type AddAddressMessageToSign,
  type AddAddressSignatureMessage,
  type Bytes,
  DOWNLOAD_TYPES,
  type DownloadMessageToSign,
  type DownloadSignatureMessage,
  type PbcAddress,
  REMOVE_ADDRESS_TYPES,
  type RemoveAddressMessageToSign,
  type RemoveAddressSignatureMessage,
  type Sharing,
  UPLOAD_TYPES,
  type UploadMessageToSign,
  type UploadSignatureMessage,
} from "./types";
import invariant from "tiny-invariant";

/** Status reported for a retired node's share, which is never requested. */
const RETIRED_STATUS = "retired";

function normalizeNodeAddress(address: string): string {
  return address.toLowerCase().replace(/^0x/, "");
}

/** Settings for {@link Client} that most callers leave at their defaults. */
export interface ClientOptions {
  /**
   * Blockchain addresses of engines that no longer serve the contract, in hex as the contract
   * state lists them. They keep their places in the contract's node list, because a node's place
   * is the x-coordinate of the share it holds, but the client sends them nothing: their shares
   * are never uploaded, and secrets are rebuilt from the other engines.
   */
  retiredNodes?: readonly string[];
}

export class Client {
  private readonly baseUrl: string;
  private readonly contractAddress: PbcAddress;
  /** One entry per node in the contract, in contract order; undefined for a retired node. */
  private engines: Array<EngineClient | undefined> | undefined;
  private readonly retiredNodes: ReadonlySet<string>;
  private readonly numToReconstruct: number;
  private walletType!: WalletType;
  private signerAddress!: string;
  private signerPublicKey: string | undefined;
  private factory: ShamirFactory;
  private numNodes: number;
  private readonly numMalicious: number;

  constructor(
    baseUrl: string,
    contractAddress: PbcAddress,
    numMalicious: number,
    numNodes: number,
    numToReconstruct: number,
    walletType: WalletType,
    signerAddress: string,
    signerPublicKey?: string,
    options: ClientOptions = {},
  ) {
    this.baseUrl = baseUrl;
    this.contractAddress = contractAddress;
    this.retiredNodes = new Set((options.retiredNodes ?? []).map(normalizeNodeAddress));
    this.numToReconstruct = numToReconstruct;
    this.numMalicious = numMalicious;

    this.reconfigure(walletType, signerAddress, signerPublicKey);
    
    this.numNodes = numNodes;
    // TODO: Make these configurable from env variables
    this.factory = new ShamirFactory({ numMalicious, numNodes, numToReconstruct });
  }

  public reconfigure(
    walletType: WalletType,
    signerAddress: string,
    signerPublicKey?: string,
  ): void {
    // @deprecated
    // Remove this method after a while
    if (["evm", "xrpl", "near", "facesign", "stellar"].includes(walletType as string)) {
      console.warn("Deprecated wallet type", walletType, ", please upgrade to latest SDK version");
      switch (walletType as string) {
        case "evm":
          walletType = "EVM";
          break;
        case "xrpl":
          walletType = "XRPL";
          break;
        case "near":
          walletType = "NEAR";
          break;
        case "stellar":
          walletType = "Stellar";
          break;
        case "facesign":
          walletType = "FaceSign";
          break;
      }
    }
    
    invariant(WALLET_TYPES.includes(walletType), `Invalid signer type: ${walletType}`);
    invariant(
      // XRPL, NEAR and FaceSign require a public key, EVM does not
      (["XRPL", "NEAR", "FaceSign"].includes(walletType) && signerPublicKey) || walletType === "EVM",
      "Signer public key is required for XRPL, NEAR and FaceSign",
    );

    this.walletType = walletType;
    // Reset engines to force re-creation of them since they are using old signer information
    this.engines = undefined;
    this.signerAddress = signerAddress;
    if (signerPublicKey) this.signerPublicKey = signerPublicKey;
  }

  public async uploadSecret(
    id: string,
    uploadSignature: UploadSignatureMessage,
    signature: Bytes,
    blindedShares: Buffer[],
  ): Promise<{ status: string }> {
    const engineClients = await this.getEngines();
    const promises = [];
    for (let i = 0; i < engineClients.length; i++) {
      const engineClient = engineClients[i];
      // A retired node's share is never sent; its commitment still goes into the signed message.
      if (engineClient === undefined) continue;
      const uploadRequest: Sharing = {
        ...uploadSignature,
        share_data: ethers.hexlify(blindedShares[i]),
      };
      promises.push(engineClient.sendUpload(id, uploadRequest, signature));
    }
    const statuses = await Promise.all(promises);

    if (statuses.every((item) => item === "201")) {
      return { status: "success" };
    }

    if (statuses.filter((item) => item === "201").length > 0) {
      return { status: "partial-success" };
    }

    return { status: "failure" };
  }

  public getBlindedShares(secret: Buffer): Buffer[] {
    // TODO: Make the number of nodes configurable from env variables
    const secretShares = this.factory.fromPlainText(this.numNodes, secret);
    var blindedShares: Buffer[] = [];
    for (let i = 0; i < secretShares.numShares(); i++) {
      blindedShares.push(Client.blindShare(secretShares.getShareBytes(i)));
    }
    return blindedShares;
  }

  public uploadMessageToSign(uploadRequest: UploadSignatureMessage): UploadMessageToSign {
    return {
      domain: this.getTypedDomain(),
      types: UPLOAD_TYPES,
      value: uploadRequest,
    };
  }

  public uploadRequest(blindedShares: Buffer[]): UploadSignatureMessage {
    console.log({ mpc: "uploading to MPC", walletType: this.walletType, address: this.signerAddress, publicKey: this.signerPublicKey });

    var address = "";
    switch (this.walletType) {
      case "EVM":
        address = `eip712:${this.signerAddress}`;
        break;
      case "XRPL":
        address = `XRPL:${this.signerPublicKey}`;
        break;
      case "NEAR":
        address = `NEAR:${this.signerPublicKey?.replace("ed25519:", "")}`;
        break;
      case "FaceSign":
        address = `FACESIGN:${this.signerPublicKey}`;
        break;
      default:
        throw new Error("Invalid signer type");
    }
    return {
      share_commitments: blindedShares.map((b) => ethers.keccak256(b)),
      recovering_addresses: [address],
    };
  }

  public downloadMessageToSign(downloadRequest: DownloadSignatureMessage): DownloadMessageToSign {
    return {
      domain: this.getTypedDomain(),
      types: DOWNLOAD_TYPES,
      value: downloadRequest,
    };
  }

  public downloadRequest(publicKey: Uint8Array): DownloadSignatureMessage {
    var address = "";
    switch (this.walletType) {
      case "EVM":
        address = `eip712:${this.signerAddress}`;
        break;
      case "XRPL":
        address = `XRPL:${this.signerPublicKey}`;
        break;
      case "NEAR":
        address = `NEAR:${this.signerPublicKey?.replace("ed25519:", "")}`;
        break;
      case "FaceSign":
        address = `FACESIGN:${this.signerPublicKey}`;
        break;
      default:
        throw new Error("Invalid signer type");
    }
    return {
      recovering_address: address,
      timestamp: Date.now(),
      public_key: ethers.hexlify(publicKey),
    };
  }

  /**
   * Downloads the shares of a secret and rebuilds it.
   *
   * `verified` says whether the shares themselves vouch for the secret. A share is a point on a
   * polynomial of degree `numMalicious`, so `numMalicious + 1` points always fit one: with only
   * that many shares, an altered share goes unnoticed and yields a wrong secret. With at least one
   * share more, an altered share no longer fits and reconstruction fails. When `verified` is
   * false, check the secret some other way (such as the public key it derives) before trusting it.
   */
  public async downloadSecret(
    id: string,
    downloadRequest: DownloadSignatureMessage,
    signature: Bytes,
    secretKey: Uint8Array,
  ): Promise<{ status: string; secret: Buffer | undefined; verified: boolean }> {
    const engineClients = await this.getEngines();
    const secretShares = await Promise.all(
      engineClients.map((engineClient) =>
        engineClient === undefined
          ? Promise.resolve({ share: undefined, status: RETIRED_STATUS })
          : engineClient.downloadAndDecrypt(id, downloadRequest, signature, secretKey),
      ),
    );

    console.log({ secretSharesDownloadStatuses: secretShares.map((item) => item.status) });

    const served = secretShares.filter((item) => item.status !== RETIRED_STATUS);
    if (served.every((item) => item.status === "404")) {
      return { status: "not-stored", secret: undefined, verified: false };
    }

    const received = secretShares.filter((item) => item.share !== undefined).length;
    var secret: Buffer;
    try {
      secret = this.factory
        .fromSharesBytes(secretShares.map((item) => item.share))
        .reconstructPlainText();
      return { status: "ok", secret, verified: received > this.numMalicious + 1 };
    } catch (_e) {
      return { status: "error", secret: undefined, verified: false };
    }
  }

  public addAddressMessageToSign(
    addressToAdd: string,
    publicKey: string | undefined,
    addressToAddType: string,
  ): AddAddressMessageToSign {
    var address = "";
    switch (this.walletType) {
      case "EVM":
        address = `eip712:${this.signerAddress}`;
        break;
      case "XRPL":
        address = `XRPL:${this.signerPublicKey}`;
        break;
      case "NEAR":
        address = `NEAR:${this.signerPublicKey?.replace("ed25519:", "")}`;
        break;
      case "FaceSign":
        address = `FACESIGN:${this.signerPublicKey}`;
        break;
      default:
        throw new Error("Invalid signer type");
    }

    var addressToAddFormatted = "";
    // @deprecated toLowerCase remove when we have updated the SDK
    switch (addressToAddType.toLowerCase()) {
      case "evm":
        addressToAddFormatted = `eip712:${addressToAdd}`;
        break;
      case "xrpl":
        addressToAddFormatted = `XRPL:${publicKey}`;
        break;
      case "near":
        addressToAddFormatted = `NEAR:${publicKey?.replace("ed25519:", "")}`;
        break;
      case "facesign":
        addressToAddFormatted = `FACESIGN:${publicKey}`;
        break;
      default:
        throw new Error("Invalid address to add type");
    }

    const value = {
      recovering_address: address,
      address_to_add: addressToAddFormatted,
      timestamp: Date.now(),
    };

    return {
      domain: this.getTypedDomain(),
      types: ADD_ADDRESS_TYPES,
      value,
    };
  }

  public removeAddressMessageToSign(
    addressToRemove: string,
    publicKey: string | undefined,
    addressToRemoveType: string,
  ): RemoveAddressMessageToSign {
    var address = "";
    switch (this.walletType) {
      case "EVM":
        address = `eip712:${this.signerAddress}`;
        break;
      case "XRPL":
        address = `XRPL:${this.signerPublicKey}`;
        break;
      case "NEAR":
        address = `NEAR:${this.signerPublicKey?.replace("ed25519:", "")}`;
        break;
      case "FaceSign":
        address = `FACESIGN:${this.signerPublicKey}`;
        break;
      default:
        throw new Error("Invalid signer type");
    }

    var addressToRemoveFormatted = "";
    // @deprecated toLowerCase remove when we have updated the SDK
    switch (addressToRemoveType.toLowerCase()) {
      case "evm":
        addressToRemoveFormatted = `eip712:${addressToRemove}`;
        break;
      case "xrpl":
        addressToRemoveFormatted = `XRPL:${publicKey}`;
        break;
      case "near":
        addressToRemoveFormatted = `NEAR:${publicKey?.replace("ed25519:", "")}`;
        break;
      case "facesign":
        addressToRemoveFormatted = `FACESIGN:${publicKey}`;
        break;
      default:
        throw new Error("Invalid address to remove type");
    }

    const value = {
      recovering_address: address,
      address_to_remove: addressToRemoveFormatted,
      timestamp: Date.now(),
    };
    return {
      domain: this.getTypedDomain(),
      types: REMOVE_ADDRESS_TYPES,
      value,
    };
  }

  public async addAddress(
    userId: string,
    message: AddAddressSignatureMessage,
    signature: string,
  ): Promise<string> {
    const engineClients = await this.getEngines();
    const promises = [];
    for (let i = 0; i < engineClients.length; i++) {
      const engineClient = engineClients[i];
      if (engineClient === undefined) continue;
      promises.push(engineClient.sendAddAddress(userId, message, signature));
    }
    const statuses = await Promise.all(promises);

    if (statuses.every((item) => item === "200")) {
      return "success";
    }

    return "failure";
  }

  public async removeAddress(
    userId: string,
    message: RemoveAddressSignatureMessage,
    signature: string,
  ): Promise<string> {
    const engineClients = await this.getEngines();
    const promises = [];
    for (let i = 0; i < engineClients.length; i++) {
      const engineClient = engineClients[i];
      if (engineClient === undefined) continue;
      promises.push(engineClient.sendRemoveAddress(userId, message, signature));
    }
    const statuses = await Promise.all(promises);

    if (statuses.every((item) => item === "200")) {
      return "success";
    }

    return "failure";
  }

  private getTypedDomain(): TypedDataDomain {
    return {
      name: "idOS secret store contract",
      version: "1",
      verifyingContract: `0x${this.contractAddress.substring(2)}`,
    };
  }

  private async getEngines(): Promise<Array<EngineClient | undefined>> {
    if (this.engines === undefined) {
      const chainController = new ChainControllerApi(new Configuration({ basePath: this.baseUrl }));
      const rawState = await chainController.getContract({ address: this.contractAddress });
      // oxlint-disable-next-line typescript/no-non-null-assertion -- we know serializedContract is present here
      const state = deserializeState(Buffer.from(rawState.serializedContract!, "base64"));
      const addresses = state.nodes.map((value) => normalizeNodeAddress(value.address.asString()));

      // A mistyped address would leave a dead engine in use, so refuse to guess.
      const unknown = [...this.retiredNodes].filter((address) => !addresses.includes(address));
      if (unknown.length > 0) {
        throw new Error(`Retired MPC nodes are not in the contract: ${unknown.join(", ")}`);
      }

      const engines = state.nodes.map((value, index) =>
        this.retiredNodes.has(addresses[index])
          ? undefined
          : new EngineClient(value.endpoint, this.contractAddress, this.walletType),
      );
      const active = engines.filter((engine) => engine !== undefined).length;
      if (active < this.numToReconstruct) {
        throw new Error(
          `Only ${active} MPC nodes are active, but ${this.numToReconstruct} are needed to rebuild a secret`,
        );
      }
      this.engines = engines;
    }
    return this.engines;
  }

  private static blindShare(share: Buffer): Buffer {
    return Buffer.concat([getRandomBytes(32), share]);
  }
}

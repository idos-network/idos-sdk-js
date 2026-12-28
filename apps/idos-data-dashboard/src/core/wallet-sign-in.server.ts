import { KwilSigner, NodeKwil } from "@idos-network/kwil-js";
import { z } from "zod";

/**
 * Lets the server learn which idOS profile a visitor owns, from the network itself.
 *
 * The server asks the gateway (KGW) for a sign-in challenge and the visitor's wallet signs it in
 * the browser. The server then completes the sign-in with that signature and calls `get_user`
 * and `get_wallets` with the session it got: KGW only answers them for the wallet that signed.
 *
 * The challenge is requested from the server, so it carries no browser Origin, and KGW only
 * accepts it when the sign-in is completed from the server too.
 */

const KGW_TIMEOUT_MS = 15_000;

const AuthInfoSchema = z.object({
  nonce: z.string().min(1),
  statement: z.string(),
  issue_at: z.string(),
  expiration_time: z.string(),
  chain_id: z.string(),
  domain: z.string(),
  version: z.string(),
  uri: z.string(),
  origin: z.string().optional(),
});

type AuthInfo = z.infer<typeof AuthInfoSchema>;

const UserSchema = z.object({
  id: z.uuid(),
  recipient_encryption_public_key: z.string(),
  encryption_password_store: z.string(),
});

const WalletSchema = z.object({
  address: z.string(),
  public_key: z.string().nullable(),
  wallet_type: z.string(),
});

export type WalletSignInChallenge = {
  nonce: string;
  /** The text the wallet signs, exactly as KGW verifies it. */
  message: string;
};

export type WalletSignature = {
  /** The signer's identifier as hex, as the browser's KwilSigner holds it. */
  sender: string;
  /** Base64 signature over the challenge message. */
  signature: string;
  signatureType: string;
};

export type SignedInProfile = {
  userId: string;
  recipientEncryptionPublicKey: string;
  encryptionPasswordStore: string;
  /** Addresses and public keys of the profile's wallets. */
  walletIdentifiers: string[];
};

/** Same text as KGW's `AuthnMessage.Serialize`, which is what it checks the signature against. */
export function composeSignInMessage(info: AuthInfo): string {
  let message = `${info.domain} wants you to sign in with your account:\n\n`;
  if (info.statement !== "") message += `${info.statement}\n`;
  message += "\n";
  message += `URI: ${info.uri}\n`;
  if (info.origin) message += `Origin: ${info.origin}\n`;
  message += `Version: ${info.version}\n`;
  message += `Chain ID: ${info.chain_id}\n`;
  message += `Nonce: ${info.nonce}\n`;
  message += `Issue At: ${info.issue_at}\n`;
  message += `Expiration Time: ${info.expiration_time}\n`;
  return message;
}

async function kgwRpc(
  nodeUrl: string,
  method: string,
  params: unknown,
): Promise<{ result: unknown; response: Response }> {
  const response = await fetch(`${nodeUrl}/rpc/v1`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(KGW_TIMEOUT_MS),
  });

  const body = (await response.json().catch(() => null)) as {
    result?: unknown;
    error?: { message?: string };
  } | null;

  if (!response.ok || !body || body.error) {
    throw new Error(`${method} failed: ${body?.error?.message ?? response.status}`);
  }

  return { result: body.result, response };
}

export async function requestWalletSignIn(nodeUrl: string): Promise<WalletSignInChallenge> {
  const { result } = await kgwRpc(nodeUrl, "kgw.authn_param", {});
  const info = AuthInfoSchema.parse(result);

  // The wallet would sign in to whatever the challenge names, so it has to name this gateway.
  if (info.domain !== nodeUrl || info.uri !== `${nodeUrl}/rpc/v1`) {
    throw new Error(`Sign-in challenge names another gateway: ${info.domain}`);
  }

  return { nonce: info.nonce, message: composeSignInMessage(info) };
}

/** The `name=value` part of the KGW session cookie. */
function sessionCookie(response: Response): string {
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0]?.trim() ?? "")
    .find((pair) => pair.startsWith("kgw_session=") && pair.length > "kgw_session=".length);

  if (!cookie) throw new Error("KGW did not start a session");
  return cookie;
}

async function callAsUser<T>(
  kwil: NodeKwil,
  signer: KwilSigner,
  cookie: string,
  name: string,
  schema: z.ZodType<T>,
): Promise<T[]> {
  const response = await kwil.call({ namespace: "main", name, inputs: [], cookie }, signer);
  if (response.data?.error) throw new Error(`${name} failed: ${response.data.error}`);
  if (response.status !== 200 || !Array.isArray(response.data?.result)) {
    throw new Error(`${name} returned no result`);
  }

  return z.array(schema).parse(response.data.result);
}

export async function completeWalletSignIn(
  nodeUrl: string,
  nonce: string,
  { sender, signature, signatureType }: WalletSignature,
): Promise<SignedInProfile> {
  const { response } = await kgwRpc(nodeUrl, "kgw.authn", {
    nonce,
    sender,
    signature: { sig: signature, type: signatureType },
  });
  const cookie = sessionCookie(response);

  // A view call only needs the sender and its signature type; the KGW session authenticates it.
  const signer = new KwilSigner(
    async () => {
      throw new Error("The server can't sign for the user");
    },
    sender,
    signatureType,
  );
  const kwil = new NodeKwil({
    kwilProvider: nodeUrl,
    chainId: "",
    timeout: KGW_TIMEOUT_MS,
    autoAuthenticate: false,
  });

  const [user] = await callAsUser(kwil, signer, cookie, "get_user", UserSchema);
  if (!user) throw new Error("The signed-in wallet has no idOS profile");

  const wallets = await callAsUser(kwil, signer, cookie, "get_wallets", WalletSchema);

  return {
    userId: user.id,
    recipientEncryptionPublicKey: user.recipient_encryption_public_key,
    encryptionPasswordStore: user.encryption_password_store,
    walletIdentifiers: wallets.flatMap(({ address, public_key }) =>
      public_key ? [address, public_key] : [address],
    ),
  };
}

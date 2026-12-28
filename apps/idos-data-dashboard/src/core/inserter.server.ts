import {
  createNodeKwilClient,
  createServerKwilSigner,
  type KwilActionClient,
} from "@idos-network/kwil-infra";
import { hexDecode } from "@idos-network/utils/codecs";
import nacl from "tweetnacl";

import { serverIdosNodeUrl } from "@/core/config.server";
import { SERVER_ENV } from "@/core/envFlags.server";

let clientPromise: Promise<KwilActionClient> | undefined;

/** A Kwil client that signs with the dashboard's issuer key, the inserter of its profiles. */
export function getInserterKwilClient(): Promise<KwilActionClient> {
  clientPromise ??= (async () => {
    const client = await createNodeKwilClient({ nodeUrl: serverIdosNodeUrl() });
    const [signer] = await createServerKwilSigner(
      nacl.sign.keyPair.fromSecretKey(hexDecode(SERVER_ENV.IDOS_ISSUER_SECRET_KEY)),
    );
    client.setSigner(signer);
    return client;
  })().catch((error: unknown) => {
    clientPromise = undefined;
    throw error;
  });

  return clientPromise;
}

import type { idOSClient, idOSClientWithUserSigner } from "@idos-network/client";
import type { WalletSelector } from "@near-wallet-selector/core";

import { WALLET_TYPES, type WalletType } from "@idos-network/kwil-infra/actions";
import { assign, fromCallback, fromPromise, setup } from "xstate";

export interface DashboardContext {
  walletType: WalletType | null;
  walletAddress: string | null;
  walletPublicKey: string | null;
  idOSClient: idOSClient | idOSClientWithUserSigner | null;
  nearSelector: WalletSelector | null;
  error: string | null;
}

export type DashboardEvent =
  | { type: "CONNECT_EVM" }
  | { type: "CONNECT_NEAR" }
  | { type: "CONNECT_STELLAR" }
  | { type: "CONNECT_XRPL" }
  | { type: "CONNECT_FACESIGN" }
  | { type: "DISCONNECT" }
  | { type: "CREATE_PROFILE" }
  | { type: "RETRY" }
  // The enclave can't open the profile's key; the user may set up a new one.
  | { type: "KEY_RESET_NEEDED" }
  | { type: "KEY_RESET_DONE" }
  | { type: "KEY_RESET_CANCEL" }
  | {
      type: "WALLET_CONNECTED";
      walletAddress: string;
      walletPublicKey: string;
      nearSelector: WalletSelector | null;
    }
  | { type: "WALLET_CONNECT_ERROR"; error: string };

export type ConnectWalletInput = {
  walletType: WalletType;
  nearSelector: WalletSelector | null;
};

export type InitializeIdOSInput = {
  walletType: WalletType;
  walletAddress: string;
  walletPublicKey: string;
  nearSelector: WalletSelector | null;
};

export type CreateProfileInput = {
  client: idOSClientWithUserSigner;
};

export type CreateProfileOutput = {
  walletAddress: string;
  walletPublicKey: string;
  walletType: WalletType;
  nearSelector: WalletSelector | null;
};

export type InitializeIdOSOutput = {
  client: idOSClient;
  hasProfile: boolean;
};

export type DisconnectInput = {
  walletType: WalletType | null;
  nearSelector: WalletSelector | null;
  idOSClient: idOSClient | null;
};

export type ConnectWalletOutput = {
  walletAddress: string;
  walletPublicKey: string;
  nearSelector: WalletSelector | null;
};

export type ReconnectWalletInput = {
  walletType: WalletType;
  walletAddress: string;
  walletPublicKey: string;
};

export type WatchEvmAccountInput = {
  walletType: WalletType | null;
  walletAddress: string | null;
};

export type ReconnectWalletOutput = {
  nearSelector: WalletSelector | null;
};

const STORAGE_KEY = "dashboard-wallet";

function getPersistedWallet(): {
  walletType: WalletType;
  walletAddress: string;
  walletPublicKey: string;
} | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof parsed.walletAddress === "string" &&
      typeof parsed.walletPublicKey === "string" &&
      typeof parsed.walletType === "string" &&
      WALLET_TYPES.includes(parsed.walletType)
    ) {
      return {
        walletType: parsed.walletType as WalletType,
        walletAddress: parsed.walletAddress,
        walletPublicKey: parsed.walletPublicKey,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function persistWallet(
  walletType: WalletType | null,
  walletAddress: string | null,
  walletPublicKey: string | null,
) {
  if (walletType && walletAddress && walletPublicKey) {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ walletType, walletAddress, walletPublicKey }),
    );
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

// Placeholder actors -- real implementations are injected via `.provide()` in dashboard.actor.ts
const noopConnectWallet = fromPromise<ConnectWalletOutput, ConnectWalletInput>(async () => {
  throw new Error("connectWallet actor not provided");
});

const noopInitializeIdOS = fromPromise<InitializeIdOSOutput, InitializeIdOSInput>(async () => {
  throw new Error("initializeIdOS actor not provided");
});

const noopDisconnect = fromPromise<void, DisconnectInput>(async () => {
  throw new Error("disconnect actor not provided");
});

const noopReconnectWallet = fromPromise<ReconnectWalletOutput, ReconnectWalletInput>(async () => {
  throw new Error("reconnectWallet actor not provided");
});

const noopCreateProfile = fromPromise<CreateProfileOutput, CreateProfileInput>(async () => {
  throw new Error("createProfile actor not provided");
});

const noopWatchEvmAccount = fromCallback<DashboardEvent, WatchEvmAccountInput>(() => {});

export const dashboardMachine = setup({
  types: {
    context: {} as DashboardContext,
    events: {} as DashboardEvent,
  },
  actors: {
    connectWallet: noopConnectWallet,
    initializeIdOS: noopInitializeIdOS,
    disconnect: noopDisconnect,
    reconnectWallet: noopReconnectWallet,
    createProfile: noopCreateProfile,
    watchEvmAccount: noopWatchEvmAccount,
  },
  guards: {
    hasPersistedWallet: () => getPersistedWallet() !== null,
    isClient: () => typeof window !== "undefined",
  },
  actions: {
    persistWalletToStorage: ({ context }) => {
      persistWallet(context.walletType, context.walletAddress, context.walletPublicKey);
    },
    clearPersistedWallet: () => {
      persistWallet(null, null, null);
    },
    resetWalletState: assign({
      walletType: () => null,
      walletAddress: () => null,
      walletPublicKey: () => null,
      nearSelector: () => null,
      error: () => null,
      idOSClient: () => null,
    }),
  },
}).createMachine({
  id: "dashboard",
  initial: "idle",
  context: {
    walletType: null,
    walletAddress: null,
    walletPublicKey: null,
    idOSClient: null,
    nearSelector: null,
    error: null,
  },
  states: {
    idle: {
      after: {
        0: [
          { target: "reconnecting", guard: "hasPersistedWallet" },
          // The session cookie is not bound to a wallet, so logout awaits its deletion.
          { target: "disconnecting", guard: "isClient" },
        ],
      },
    },

    disconnected: {
      entry: assign({ error: () => null }),
      on: {
        CONNECT_EVM: {
          target: "connecting",
          actions: assign({ walletType: () => "EVM" as const }),
        },
        CONNECT_NEAR: {
          target: "connecting",
          actions: assign({ walletType: () => "NEAR" as const }),
        },
        CONNECT_STELLAR: {
          target: "connecting",
          actions: assign({ walletType: () => "Stellar" as const }),
        },
        CONNECT_XRPL: {
          target: "connecting",
          actions: assign({ walletType: () => "XRPL" as const }),
        },
        CONNECT_FACESIGN: {
          target: "connecting",
          actions: assign({ walletType: () => "FaceSign" as const }),
        },
      },
    },

    connecting: {
      invoke: {
        src: "connectWallet",
        input: ({ context }): ConnectWalletInput => {
          if (!context.walletType) {
            throw new Error("walletType not set");
          }

          return {
            walletType: context.walletType,
            nearSelector: context.nearSelector,
          };
        },
        onDone: {
          target: "initializingIdOS",
          actions: [
            assign({
              walletAddress: ({ event }) => event.output.walletAddress,
              walletPublicKey: ({ event }) => event.output.walletPublicKey,
              nearSelector: ({ event }) => event.output.nearSelector,
            }),
            "persistWalletToStorage",
          ],
        },
        onError: [
          {
            target: "disconnecting",
            guard: ({ event }) =>
              event.error instanceof Error && event.error.message === "Connection cancelled",
          },
          {
            target: "error",
            actions: assign({
              error: ({ event }) => {
                console.error("Failed to connect wallet", event.error);
                return event.error instanceof Error
                  ? event.error.message
                  : "Failed to connect wallet";
              },
            }),
          },
        ],
      },
      on: {
        WALLET_CONNECTED: {
          target: "initializingIdOS",
          actions: [
            assign({
              walletAddress: ({ event }) => event.walletAddress,
              walletPublicKey: ({ event }) => event.walletPublicKey,
              nearSelector: ({ event }) => event.nearSelector,
            }),
            "persistWalletToStorage",
          ],
        },
        WALLET_CONNECT_ERROR: {
          target: "disconnecting",
          actions: assign({
            error: ({ event }) => event.error,
          }),
        },
        CONNECT_EVM: {
          target: "connecting",
          actions: assign({ walletType: () => "EVM" as const }),
        },
        CONNECT_NEAR: {
          target: "connecting",
          actions: assign({ walletType: () => "NEAR" as const }),
        },
        CONNECT_STELLAR: {
          target: "connecting",
          actions: assign({ walletType: () => "Stellar" as const }),
        },
        CONNECT_XRPL: {
          target: "connecting",
          actions: assign({ walletType: () => "XRPL" as const }),
        },
        CONNECT_FACESIGN: {
          target: "connecting",
          actions: assign({ walletType: () => "FaceSign" as const }),
        },
      },
    },

    reconnecting: {
      entry: assign(() => {
        const persisted = getPersistedWallet();
        if (!persisted) {
          return {};
        }
        return {
          walletType: persisted.walletType,
          walletAddress: persisted.walletAddress,
          walletPublicKey: persisted.walletPublicKey,
        };
      }),
      invoke: {
        src: "reconnectWallet",
        input: ({ context }): ReconnectWalletInput => {
          if (!context.walletType || !context.walletAddress || !context.walletPublicKey) {
            throw new Error("Missing persisted wallet data");
          }
          return {
            walletType: context.walletType,
            walletAddress: context.walletAddress,
            walletPublicKey: context.walletPublicKey,
          };
        },
        onDone: {
          target: "initializingIdOS",
          actions: assign({
            nearSelector: ({ event }) => event.output.nearSelector,
          }),
        },
        onError: {
          target: "disconnecting",
          actions: ["resetWalletState", "clearPersistedWallet"],
        },
      },
    },

    initializingIdOS: {
      invoke: [
        {
          src: "initializeIdOS",
          input: ({ context }): InitializeIdOSInput => {
            if (!context.walletType || !context.walletAddress || !context.walletPublicKey) {
              throw new Error("Missing wallet data for idOS initialization");
            }
            return {
              walletType: context.walletType,
              walletAddress: context.walletAddress,
              walletPublicKey: context.walletPublicKey,
              nearSelector: context.nearSelector,
            };
          },
          onDone: [
            {
              target: "loggedIn",
              guard: ({ event }) => event.output.hasProfile,
              actions: assign({
                idOSClient: ({ event }) => event.output.client,
              }),
            },
            {
              target: "noProfile",
              actions: assign({
                idOSClient: ({ event }) => event.output.client,
              }),
            },
          ],
          onError: {
            target: "error",
            actions: assign({
              error: ({ event }) => {
                console.error("Failed to initialize idOS", event.error);
                return event.error instanceof Error
                  ? event.error.message
                  : "Failed to initialize idOS";
              },
            }),
          },
        },
        {
          src: "watchEvmAccount",
          input: ({ context }): WatchEvmAccountInput => ({
            walletType: context.walletType,
            walletAddress: context.walletAddress,
          }),
        },
      ],
      on: {
        DISCONNECT: "disconnecting",
      },
    },

    noProfile: {
      invoke: {
        src: "watchEvmAccount",
        input: ({ context }): WatchEvmAccountInput => ({
          walletType: context.walletType,
          walletAddress: context.walletAddress,
        }),
      },
      on: {
        DISCONNECT: "disconnecting",
        CREATE_PROFILE: "creatingProfile",
      },
    },

    creatingProfile: {
      invoke: [
        {
          src: "createProfile",
          input: ({ context }): CreateProfileInput => {
            if (!context.idOSClient) {
              throw new Error("idOS client not available");
            }

            if (context.idOSClient.state !== "with-user-signer") {
              throw new Error("idOS client is not a user signer");
            }

            return {
              client: context.idOSClient,
            };
          },
          onDone: {
            target: "initializingIdOS",
            actions: [
              assign({
                walletAddress: ({ event }) => event.output.walletAddress,
                walletPublicKey: ({ event }) => event.output.walletPublicKey,
                nearSelector: ({ event }) => event.output.nearSelector,
              }),
              "persistWalletToStorage",
            ],
          },
          onError: {
            target: "error",
            actions: assign({
              error: ({ event }) => {
                console.error("Failed to create Facesign profile", event.error);
                return event.error instanceof Error
                  ? event.error.message
                  : "Failed to create Facesign profile";
              },
            }),
          },
        },
        {
          src: "watchEvmAccount",
          input: ({ context }): WatchEvmAccountInput => ({
            walletType: context.walletType,
            walletAddress: context.walletAddress,
          }),
        },
      ],
      on: {
        DISCONNECT: "disconnecting",
      },
    },

    loggedIn: {
      invoke: {
        src: "watchEvmAccount",
        input: ({ context }): WatchEvmAccountInput => ({
          walletType: context.walletType,
          walletAddress: context.walletAddress,
        }),
      },
      on: {
        DISCONNECT: "disconnecting",
        KEY_RESET_NEEDED: "keyReset",
      },
    },

    keyReset: {
      invoke: {
        src: "watchEvmAccount",
        input: ({ context }): WatchEvmAccountInput => ({
          walletType: context.walletType,
          walletAddress: context.walletAddress,
        }),
      },
      on: {
        DISCONNECT: "disconnecting",
        // Logging in again picks up the profile's new key.
        KEY_RESET_DONE: "initializingIdOS",
        KEY_RESET_CANCEL: "loggedIn",
      },
    },

    error: {
      invoke: {
        src: "watchEvmAccount",
        input: ({ context }): WatchEvmAccountInput => ({
          walletType: context.walletType,
          walletAddress: context.walletAddress,
        }),
      },
      on: {
        RETRY: [
          {
            // A new wallet must not inherit a session cookie or FaceSign key the delete did not clear.
            guard: ({ context }) =>
              context.error === "Failed to delete session" ||
              context.error === "Failed to clear FaceSign keys",
            target: "disconnecting",
          },
          {
            target: "connecting",
            actions: assign({ error: () => null }),
          },
        ],
        DISCONNECT: "disconnecting",
      },
    },

    disconnecting: {
      invoke: {
        src: "disconnect",
        input: ({ context }): DisconnectInput => ({
          walletType: context.walletType,
          nearSelector: context.nearSelector,
          idOSClient: context.idOSClient,
        }),
        onDone: {
          target: "disconnected",
          actions: ["resetWalletState", "clearPersistedWallet"],
        },
        onError: [
          {
            guard: ({ event }) =>
              event.error instanceof Error &&
              event.error.message === "Failed to clear FaceSign keys",
            target: "error",
            actions: assign({
              error: ({ event }) =>
                event.error instanceof Error
                  ? event.error.message
                  : "Failed to clear FaceSign keys",
            }),
          },
          {
            target: "error",
            actions: assign({
              error: ({ event }) =>
                event.error instanceof Error ? event.error.message : "Failed to disconnect",
            }),
          },
        ],
      },
    },
  },
});

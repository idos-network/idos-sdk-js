import { KeyRoundIcon, LogOutIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useIDOSClient } from "@/hooks/idOS";
import {
  ApiError,
  keyResetApi,
  markCredentialCleanup,
  signInWithWallet,
  withWalletSignIn,
} from "@/lib/key-reset";
import { useActorRef } from "@/machines/dashboard/provider";

export const SUPPORT_EMAIL = "support@idos.network";

type Step =
  | { name: "confirm" }
  | { name: "checking" }
  | { name: "ready"; restorable: boolean }
  | { name: "creating"; restorable: boolean }
  | { name: "unavailable" }
  | { name: "failed"; retry: Step };

function waitForEnclaveDismiss(signal: AbortSignal) {
  return new Promise<never>((_resolve, reject) => {
    document.addEventListener(
      "idos:enclave-dismissed",
      () => reject(new DOMException("Enclave dismissed", "AbortError")),
      { once: true, signal },
    );
  });
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background flex min-h-screen items-center justify-center p-6">
      <div className="bg-card relative w-full max-w-2xl overflow-hidden rounded-3xl border p-8 shadow-sm lg:p-10">
        <div className="from-primary/12 via-primary/4 pointer-events-none absolute inset-x-0 top-0 h-40 bg-linear-to-b to-transparent" />
        <div className="relative flex flex-col items-center text-center">
          <div className="bg-primary/10 text-primary mb-5 flex size-16 items-center justify-center rounded-2xl border">
            <KeyRoundIcon size={28} />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Shown when the enclave can't open the profile's encryption key. A profile the dashboard
 * allows to reset its key can set up a new one here; any other gets a support contact.
 */
export function KeyResetScreen() {
  const client = useIDOSClient();
  const { send } = useActorRef();
  const [step, setStep] = useState<Step>({ name: "confirm" });

  const check = async () => {
    setStep({ name: "checking" });
    try {
      await signInWithWallet(client);
      const [allowed, restorable] = await Promise.all([
        keyResetApi.allowed(),
        // A failed check only hides the line about the restore, which is retried later anyway.
        keyResetApi.restorable().catch(() => false),
      ]);
      setStep(allowed ? { name: "ready", restorable } : { name: "unavailable" });
    } catch (error) {
      console.error("Failed to check the profile's key", error);
      setStep({ name: "failed", retry: { name: "confirm" } });
    }
  };

  const createKey = async (restorable: boolean) => {
    setStep({ name: "creating", restorable });
    const controller = new AbortController();
    try {
      const profile = await Promise.race([
        client.enclaveProvider.resetUserEncryptionProfile(),
        waitForEnclaveDismiss(controller.signal),
      ]);
      await withWalletSignIn(client, () => keyResetApi.writeKey(profile.userEncryptionPublicKey));
      markCredentialCleanup(client.user.id);
      send({ type: "KEY_RESET_DONE" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setStep({ name: "ready", restorable });
      } else if (error instanceof ApiError && error.status === 403) {
        setStep({ name: "unavailable" });
      } else {
        console.error("Failed to set up a new key", error);
        setStep({ name: "failed", retry: { name: "ready", restorable } });
      }
    } finally {
      controller.abort();
    }
  };

  const notNow = (
    <Button
      size="xl"
      variant="secondary"
      onClick={() => send({ type: "KEY_RESET_CANCEL" })}
      className="flex-1 rounded-xl"
    >
      Not now
    </Button>
  );

  switch (step.name) {
    case "confirm":
      return (
        <Frame>
          <div className="max-w-xl space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-balance">Confirm your wallet</h1>
            <p className="text-muted-foreground text-base leading-7 text-pretty">
              Your profile's encryption key can't be opened. Sign a message with your wallet so we
              can check your profile. Signing doesn't send a transaction.
            </p>
          </div>
          <div className="mt-8 flex w-full max-w-lg flex-col gap-3 sm:flex-row">
            <Button size="xl" onClick={check} className="flex-1 rounded-xl">
              Continue
            </Button>
            {notNow}
          </div>
        </Frame>
      );

    case "checking":
      return (
        <Frame>
          <Spinner className="size-6" />
          <p className="text-muted-foreground mt-4">Checking your profile…</p>
        </Frame>
      );

    case "ready":
    case "creating":
      return (
        <Frame>
          <div className="max-w-xl space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-balance">
              Set up a new encryption key
            </h1>
            <p className="text-muted-foreground text-base leading-7 text-pretty">
              Your profile needs a new encryption key to keep working. Credentials protected by the
              previous key can't be opened.
            </p>
            {step.restorable ? (
              <p className="text-muted-foreground text-base leading-7 text-pretty">
                Your KYC credential will be restored with the new key.
              </p>
            ) : null}
          </div>
          <div className="mt-8 flex w-full max-w-lg flex-col gap-3 sm:flex-row">
            <Button
              size="xl"
              onClick={() => createKey(step.restorable)}
              isLoading={step.name === "creating"}
              className="flex-1 rounded-xl"
            >
              Create new key
            </Button>
            {notNow}
          </div>
        </Frame>
      );

    case "unavailable":
      return (
        <Frame>
          <div className="max-w-xl space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-balance">
              Your encryption key can't be opened
            </h1>
            <p className="text-muted-foreground text-base leading-7 text-pretty">
              Contact us at{" "}
              <a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>
                {SUPPORT_EMAIL}
              </a>{" "}
              and we'll help you with your profile.
            </p>
          </div>
          <div className="mt-8 flex w-full max-w-lg flex-col gap-3 sm:flex-row">
            <Button
              size="xl"
              variant="secondary"
              onClick={() => send({ type: "KEY_RESET_CANCEL" })}
              className="flex-1 rounded-xl"
            >
              Back to dashboard
            </Button>
            <Button
              size="xl"
              variant="secondary"
              onClick={() => send({ type: "DISCONNECT" })}
              className="flex-1 gap-2 rounded-xl"
            >
              <LogOutIcon size={20} />
              Disconnect wallet
            </Button>
          </div>
        </Frame>
      );

    case "failed":
      return (
        <Frame>
          <div className="max-w-xl space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-balance">Something went wrong</h1>
            <p className="text-muted-foreground text-base leading-7 text-pretty">
              Please try again. If it keeps failing, contact{" "}
              <a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </div>
          <div className="mt-8 flex w-full max-w-lg flex-col gap-3 sm:flex-row">
            <Button size="xl" onClick={() => setStep(step.retry)} className="flex-1 rounded-xl">
              Try again
            </Button>
            {notNow}
          </div>
        </Frame>
      );
  }
}

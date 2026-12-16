import type { idOSClientLoggedIn, idOSCredentialListItem } from "@idos-network/client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { SUPPORT_EMAIL } from "@/components/key-reset/key-reset-screen";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useIDOSClient } from "@/hooks/idOS";
import {
  credentialRecipientWallet,
  restoreCredential,
  scanOwnCredentials,
} from "@/lib/credential-restore";
import { safeParse } from "@/lib/credential-utils";
import {
  CREDENTIAL_UNREADABLE_EVENT,
  clearCredentialCleanup,
  isCredentialCleanupPending,
  keyResetApi,
  withWalletSignIn,
} from "@/lib/key-reset";

type Step =
  | { name: "intro" }
  | { name: "checking"; message: string }
  | {
      name: "review";
      restored: boolean;
      restoreFailed: boolean;
      unreadable: idOSCredentialListItem[];
    }
  | { name: "deleting"; unreadable: idOSCredentialListItem[] }
  | { name: "done"; deleted: number; notDeleted: number; restoreFailed: boolean };

const DISMISSED_KEY_PREFIX = "idos:credential-cleanup-dismissed:";

function credentialLabel(credential: idOSCredentialListItem): string {
  const notes = safeParse<{ type?: unknown; issuer?: unknown }>(credential.public_notes);
  const type = typeof notes.type === "string" ? notes.type : "Credential";
  return typeof notes.issuer === "string" ? `${type} from ${notes.issuer}` : type;
}

async function checkCredentials(
  client: idOSClientLoggedIn,
  report: (message: string) => void,
): Promise<Extract<Step, { name: "review" }>> {
  report("Checking which credentials your key can open…");
  const scan = await scanOwnCredentials(client);

  let restored = false;
  let restoreFailed = false;
  let unreadable = scan.unreadable;
  try {
    const restorable = await withWalletSignIn(client, keyResetApi.restorable);
    if (restorable) {
      report("Restoring your KYC credential. Confirm the requests in your wallet…");
      const prepared = await keyResetApi.prepareRestore(credentialRecipientWallet(client));
      const result = await restoreCredential(client, prepared, scan);
      restored = result.restored;
      unreadable = unreadable.filter(({ id }) => !result.replacedIds.includes(id));
    }
  } catch (error) {
    console.error("Failed to restore a credential", error);
    restoreFailed = true;
  }

  return { name: "review", restored, restoreFailed, unreadable };
}

function CleanupDialog({ onClose }: { onClose: (finished: boolean) => void }) {
  const client = useIDOSClient();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>({ name: "intro" });

  const start = async () => {
    setStep({ name: "checking", message: "Checking your credentials…" });
    try {
      const review = await checkCredentials(client, (message) =>
        setStep({ name: "checking", message }),
      );
      if (review.restored) await queryClient.invalidateQueries({ queryKey: ["credentials"] });
      setStep(review);
    } catch (error) {
      console.error("Failed to check credentials", error);
      toast.error("Couldn't check your credentials", { description: "Please try again later." });
      onClose(false);
    }
  };

  const deleteUnreadable = async (unreadable: idOSCredentialListItem[], restoreFailed: boolean) => {
    setStep({ name: "deleting", unreadable });
    let deleted = 0;
    // One at a time: each deletion is a transaction the wallet signs.
    for (const credential of unreadable) {
      try {
        await client.removeCredential(credential.id);
        deleted += 1;
      } catch (error) {
        console.error("Failed to delete a credential", error);
      }
    }
    await queryClient.invalidateQueries({ queryKey: ["credentials"] });
    setStep({
      name: "done",
      deleted,
      notDeleted: unreadable.length - deleted,
      restoreFailed,
    });
  };

  const finish = (restoreFailed: boolean) => onClose(!restoreFailed);
  const busy = step.name === "checking" || step.name === "deleting";

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose(false)}>
      <DialogContent showCloseButton={!busy}>
        {step.name === "intro" ? (
          <>
            <DialogHeader>
              <DialogTitle>Review your credentials</DialogTitle>
              <DialogDescription>
                Some credentials were protected by your previous encryption key. Check which ones
                can't be opened anymore and clean them up.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2.5">
              <Button variant="secondary" onClick={() => onClose(false)}>
                Not now
              </Button>
              <Button onClick={start}>Check credentials</Button>
            </DialogFooter>
          </>
        ) : null}

        {step.name === "checking" || step.name === "deleting" ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <Spinner className="size-6" />
            <p className="text-muted-foreground">
              {step.name === "checking"
                ? step.message
                : "Deleting credentials. Confirm the requests in your wallet…"}
            </p>
          </div>
        ) : null}

        {step.name === "review" ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {step.unreadable.length > 0
                  ? "Credentials that can't be opened"
                  : "Your credentials are ready"}
              </DialogTitle>
              <DialogDescription>
                {step.restored ? "Your KYC credential was restored with your new key. " : ""}
                {step.restoreFailed
                  ? "Your KYC credential couldn't be restored right now. We'll try again the next time you log in. "
                  : ""}
                {step.unreadable.length > 0
                  ? `${step.unreadable.length === 1 ? "This credential is" : "These credentials are"} protected by your previous key and can't be opened. You can delete ${step.unreadable.length === 1 ? "it" : "them"}.`
                  : "All your credentials can be opened with your key."}
              </DialogDescription>
            </DialogHeader>
            {step.unreadable.length > 0 ? (
              <ul className="bg-muted max-h-48 list-inside list-disc overflow-auto rounded-lg p-4 text-sm">
                {step.unreadable.map((credential) => (
                  <li key={credential.id}>{credentialLabel(credential)}</li>
                ))}
              </ul>
            ) : null}
            <DialogFooter className="gap-2.5">
              {step.unreadable.length > 0 ? (
                <>
                  <Button variant="secondary" onClick={() => finish(step.restoreFailed)}>
                    Keep them
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => deleteUnreadable(step.unreadable, step.restoreFailed)}
                  >
                    Delete {step.unreadable.length}{" "}
                    {step.unreadable.length === 1 ? "credential" : "credentials"}
                  </Button>
                </>
              ) : (
                <Button onClick={() => finish(step.restoreFailed)}>Done</Button>
              )}
            </DialogFooter>
          </>
        ) : null}

        {step.name === "done" ? (
          <>
            <DialogHeader>
              <DialogTitle>Credentials deleted</DialogTitle>
              <DialogDescription>
                {`Deleted ${step.deleted} ${step.deleted === 1 ? "credential" : "credentials"}.`}
                {step.notDeleted > 0
                  ? ` ${step.notDeleted} couldn't be deleted. A credential shared under a locked access grant can only be deleted after the lock ends. Contact ${SUPPORT_EMAIL} if you need help.`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={() => finish(step.restoreFailed)}>Done</Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Offers to deal with credentials the profile's key can't open: right after a new key is set
 * up, and again at the next login if that stopped halfway. A credential that fails to decrypt
 * elsewhere in the dashboard brings up the offer as well.
 */
export function CredentialCleanup() {
  const client = useIDOSClient();
  const userId = client.user.id;
  const dismissedKey = `${DISMISSED_KEY_PREFIX}${userId}`;
  const isDismissed = useCallback(
    () => sessionStorage.getItem(dismissedKey) !== null,
    [dismissedKey],
  );
  // Mounted again for each login (see the key where it is rendered), so this reads once per login.
  const [open, setOpen] = useState(() => isCredentialCleanupPending(userId) && !isDismissed());

  useEffect(() => {
    const onUnreadable = () => {
      if (isDismissed()) return;
      toast("Some credentials can't be opened with your key", {
        id: CREDENTIAL_UNREADABLE_EVENT,
        action: { label: "Review", onClick: () => setOpen(true) },
      });
    };
    document.addEventListener(CREDENTIAL_UNREADABLE_EVENT, onUnreadable);
    return () => document.removeEventListener(CREDENTIAL_UNREADABLE_EVENT, onUnreadable);
  }, [userId, isDismissed]);

  if (!open) return null;

  return (
    <CleanupDialog
      onClose={(finished) => {
        setOpen(false);
        // Not offered again on this visit; an unfinished cleanup is offered at the next login.
        sessionStorage.setItem(dismissedKey, "1");
        if (finished) clearCredentialCleanup(userId);
      }}
    />
  );
}

"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

export const AGE_VERIFIED_STORAGE_KEY = "whispr_age_verified";

function isAgeVerified(): boolean {
  try {
    return localStorage.getItem(AGE_VERIFIED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function StartChatButton() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function handleStartClick() {
    if (isAgeVerified()) {
      router.push("/chat");
      return;
    }
    dialogRef.current?.showModal();
  }

  function handleClose() {
    dialogRef.current?.close();
    triggerRef.current?.focus();
  }

  function handleConfirm() {
    try {
      localStorage.setItem(AGE_VERIFIED_STORAGE_KEY, "true");
    } catch {
      // Proceed even if browser blocks storage
    }
    dialogRef.current?.close();
    router.push("/chat");
  }

  function handleBackdropClick(event: React.MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) {
      handleClose();
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleStartClick}
        className="mt-8 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-accent px-8 text-sm font-semibold text-accent-foreground shadow-[var(--btn-shadow)] transition-transform hover:-translate-y-px active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        Start Chat
        <ArrowRight className="size-4" strokeWidth={2.2} aria-hidden="true" />
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="age-gate-title"
        aria-describedby="age-gate-description"
        onClick={handleBackdropClick}
        onCancel={(event) => {
          event.preventDefault();
          handleClose();
        }}
        className="whispr-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-surface p-6 text-left text-foreground shadow-2xl"
      >
        <h2 id="age-gate-title" className="text-base font-semibold">
          Are you 18+?
        </h2>
        <p
          id="age-gate-description"
          className="mt-1.5 text-xs leading-relaxed text-muted-foreground"
        >
          Whispr is for adults only. Be respectful, and don&apos;t share phone
          numbers or links.
        </p>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-border bg-transparent px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Leave
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-accent px-5 text-xs font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Yes, I&apos;m 18+
          </button>
        </div>
      </dialog>
    </>
  );
}

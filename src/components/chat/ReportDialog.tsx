"use client";

import { useEffect, useRef, useState } from "react";

const REPORT_REASONS = [
  "Harassment / Abuse",
  "Spam / Scam / Links",
  "Doxxing / Phone Sharing",
  "Illegal / Harmful Content",
  "Other",
] as const;

interface ReportDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
  title?: string;
  description?: string;
}

export function ReportDialog({
  open,
  onClose,
  onSubmit,
  title = "Report stranger",
  description = "Only the last 20 messages from this chat are sent to moderators for safety review.",
}: ReportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleClose() {
    setDetails("");
    setSelectedReason(REPORT_REASONS[0]);
    onClose();
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const extra = details.trim();
    const finalReason = extra ? `${selectedReason}: ${extra}` : selectedReason;
    onSubmit(finalReason.slice(0, 300));
    handleClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="report-dialog-title"
      aria-describedby="report-dialog-desc"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          handleClose();
        }
      }}
      className="whispr-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-surface p-6 text-left text-foreground shadow-2xl"
    >
      <form onSubmit={handleSubmit}>
        <h2 id="report-dialog-title" className="text-base font-semibold tracking-[-0.01em]">
          {title}
        </h2>
        <p id="report-dialog-desc" className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>

        <div className="mt-4 space-y-1.5" role="radiogroup" aria-label="Report reason">
          {REPORT_REASONS.map((reason) => {
            const active = selectedReason === reason;
            return (
              <button
                key={reason}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedReason(reason)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-all duration-150 ${
                  active
                    ? "border-accent bg-accent/10 text-foreground"
                    : "border-border bg-transparent text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                <span>{reason}</span>
                <span
                  className={`size-3.5 rounded-full border ${
                    active ? "border-accent bg-accent" : "border-border"
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>

        <textarea
          rows={2}
          maxLength={200}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Optional details…"
          aria-label="Optional report details"
          className="mt-3 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
        />

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-border bg-transparent px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-red-500 px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            Submit report
          </button>
        </div>
      </form>
    </dialog>
  );
}

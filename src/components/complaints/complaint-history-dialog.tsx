"use client";

import { useEffect, useId, useState } from "react";
import type { ComplaintData, ComplaintTimelineEvent } from "@/lib/data";
import ModalPortal from "@/components/ui/modal-portal";

type ComplaintHistoryDialogProps = {
  title: string;
  status: ComplaintData["status"];
  events: ComplaintTimelineEvent[];
  detail?: string;
};

function eventTitle(event: ComplaintTimelineEvent) {
  switch (event.action) {
    case "complaint.created": return "Laporan dibuat";
    case "complaint.started": return "Mulai dikerjakan";
    case "complaint.resolved": return "Laporan selesai";
    case "complaint.reopened": return "Dikembalikan ke status baru";
    case "complaint.status_changed": {
      const summary = event.summary.toLowerCase();
      if (summary.includes("resolved") || summary.includes("selesai")) return "Laporan selesai";
      if (summary.includes("in progress") || summary.includes("dikerjakan")) return "Mulai dikerjakan";
      return "Status laporan diperbarui";
    }
    default: return "Pembaruan laporan";
  }
}

function statusLabel(status: ComplaintData["status"]) {
  if (status === "OPEN") return "Baru";
  if (status === "IN_PROGRESS") return "Sedang dikerjakan";
  return "Selesai";
}

function formattedDateTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function ComplaintHistoryDialog({ title, status, events, detail }: ComplaintHistoryDialogProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-zinc-700 bg-zinc-800/70 px-3 py-1.5 text-[11px] font-medium text-zinc-100 transition-colors hover:bg-zinc-700"
      >
        Riwayat proses
      </button>

      {open && (
        <ModalPortal>
        <div
          className="kost-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="kost-modal-card w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 text-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-zinc-700 px-5 py-4">
              <div className="min-w-0">
                <h2 id={titleId} className="text-base font-semibold text-white">Riwayat proses laporan</h2>
                <p className="mt-1 truncate text-xs text-zinc-400">{title}{detail ? ` · ${detail}` : ""}</p>
              </div>
              <button type="button" aria-label="Tutup riwayat" onClick={() => setOpen(false)} className="rounded-md px-2 py-1 text-lg leading-none text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">×</button>
            </header>

            <div className="max-h-[min(65dvh,520px)] space-y-4 overflow-y-auto px-5 py-5">
              <div className="flex items-center justify-between rounded-xl border border-zinc-700 bg-zinc-800/60 px-3 py-2.5">
                <span className="text-xs text-zinc-500">Status saat ini</span>
                <span className="text-xs font-semibold text-zinc-100">{statusLabel(status)}</span>
              </div>

              {events.length ? (
                <ol className="space-y-0">
                  {events.map((event, index) => (
                    <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
                      {index < events.length - 1 && <span aria-hidden="true" className="absolute left-[7px] top-4 h-full w-px bg-zinc-700" />}
                      <span aria-hidden="true" className={`relative mt-1 h-4 w-4 shrink-0 rounded-full border-[3px] ${index === events.length - 1 ? "border-blue-500 bg-blue-100" : "border-zinc-500 bg-white"}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <h3 className="text-sm font-semibold text-zinc-100">{eventTitle(event)}</h3>
                          <time dateTime={event.createdAt} className="text-[11px] text-zinc-500">{formattedDateTime(event.createdAt)} WIB</time>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-400">{event.summary}</p>
                        <p className="mt-1.5 text-[11px] text-zinc-500">Oleh {event.actor}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="rounded-xl border border-dashed border-zinc-700 px-4 py-6 text-center text-xs text-zinc-500">Belum ada riwayat proses untuk laporan ini.</p>
              )}
            </div>

            <footer className="flex justify-end border-t border-zinc-700 px-5 py-3">
              <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-white">Tutup</button>
            </footer>
          </section>
        </div>
        </ModalPortal>
      )}
    </>
  );
}

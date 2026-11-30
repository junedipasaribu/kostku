import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import PrintReceiptButton from "./print-button";

export const dynamic = "force-dynamic";

const months = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function formatDate(date: Date, timeZone: string) {
  return date.toLocaleDateString("id-ID", {
    dateStyle: "long",
    timeZone,
  });
}

function formatRupiah(amount: number) {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

export default async function TenantPaymentReceiptPage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const user = await getSessionUser();
  if (!user?.tenantId || user.role !== "TENANT") redirect("/login");

  const { invoiceId } = await params;
  const [invoice, building] = await Promise.all([
    prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        tenantId: user.tenantId,
        status: "PAID",
        paidAt: { not: null },
      },
      select: {
        invoiceNumber: true,
        periodMonth: true,
        periodYear: true,
        amount: true,
        dueDate: true,
        paidAt: true,
        paymentMethod: true,
        tenant: {
          select: {
            fullName: true,
            room: { select: { roomNumber: true, type: true } },
          },
        },
      },
    }),
    prisma.buildingConfig.findUnique({
      where: { id: "default" },
      select: { name: true, address: true, ownerName: true },
    }),
  ]);

  if (!invoice?.paidAt) notFound();

  return (
    <section className="kost-receipt-print-area mx-auto w-full max-w-2xl space-y-4">
      <div className="kost-receipt-actions flex items-center justify-between gap-3">
        <Link href="/portal/tagihan" className="text-sm text-zinc-400 transition-colors hover:text-white">
          Kembali ke tagihan
        </Link>
        <PrintReceiptButton />
      </div>

      <article className="kost-receipt-paper rounded-2xl border p-6 shadow-xl sm:p-10">
        <header className="flex items-start justify-between gap-4 border-b pb-6">
          <div>
            <p className="kost-receipt-muted text-xs font-semibold uppercase tracking-[0.16em]">Bukti pembayaran sewa</p>
            <h1 className="mt-2 text-2xl font-bold">{building?.name || "Kostku"}</h1>
            {building?.address && <p className="kost-receipt-muted mt-1 max-w-sm text-sm">{building.address}</p>}
          </div>
          <span className="kost-receipt-badge rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide">Lunas</span>
        </header>

        <div className="grid gap-5 border-b py-6 sm:grid-cols-2">
          <div>
            <p className="kost-receipt-muted text-xs">Nomor invoice</p>
            <p className="mt-1 font-semibold">{invoice.invoiceNumber}</p>
          </div>
          <div>
            <p className="kost-receipt-muted text-xs">Status pembayaran</p>
            <p className="mt-1 font-semibold">Terverifikasi</p>
          </div>
          <div>
            <p className="kost-receipt-muted text-xs">Nama penghuni</p>
            <p className="mt-1 font-semibold">{invoice.tenant.fullName}</p>
          </div>
          <div>
            <p className="kost-receipt-muted text-xs">Kamar</p>
            <p className="mt-1 font-semibold">{invoice.tenant.room.roomNumber} · {invoice.tenant.room.type}</p>
          </div>
          <div>
            <p className="kost-receipt-muted text-xs">Periode sewa</p>
            <p className="mt-1 font-semibold">{months[invoice.periodMonth - 1]} {invoice.periodYear}</p>
          </div>
          <div>
            <p className="kost-receipt-muted text-xs">Metode pembayaran</p>
            <p className="mt-1 font-semibold">{invoice.paymentMethod || "Tidak dicatat"}</p>
          </div>
          <div>
            <p className="kost-receipt-muted text-xs">Jatuh tempo</p>
            <p className="mt-1 font-semibold">{formatDate(invoice.dueDate, "UTC")}</p>
          </div>
          <div>
            <p className="kost-receipt-muted text-xs">Diverifikasi pada</p>
            <p className="mt-1 font-semibold">{formatDate(invoice.paidAt, "Asia/Jakarta")}</p>
          </div>
        </div>

        <div className="kost-receipt-total mt-6 flex items-center justify-between gap-4 rounded-xl border p-4 sm:p-5">
          <span className="text-sm font-semibold">Total dibayar</span>
          <span className="text-xl font-bold sm:text-2xl">{formatRupiah(invoice.amount)}</span>
        </div>

        <footer className="kost-receipt-muted mt-8 border-t pt-5 text-xs leading-relaxed">
          <p>Pembayaran ini telah diverifikasi oleh pengelola {building?.name || "Kostku"}.</p>
          {building?.ownerName && <p className="mt-1">Pengelola: {building.ownerName}</p>}
          <p className="mt-3">Simpan dokumen ini sebagai bukti pembayaran sewa Anda.</p>
        </footer>
      </article>
    </section>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useKost } from "@/lib/kost-context";
import { RoomData } from "@/lib/data";
import ImageUploader from "@/components/ui/image-uploader";
import ModalPortal from "@/components/ui/modal-portal";
import { formatRupiahInput, parseRupiahInput } from "@/lib/rupiah";
import { safeAssetUrl } from "@/lib/safe-values";
import {
  computeOccupancy,
  groupByFloor,
  nextDueInvoice,
  priceRoundingHint,
  ROOM_STATUS_LABEL,
  sortRooms,
  type RoomSortKey,
} from "@/lib/room-ui";
import {
  Plus,
  X,
  Pencil,
  Trash2,
  Search,
  Check,
  CheckCircle2,
  MoreHorizontal,
  AlertTriangle,
  UserRound,
  Building,
  Bed,
  Layers,
  Wrench,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

type RoomViewMode = "cards" | "floor";

function RoomPhoto({ room }: { room: RoomData }) {
  const source = safeAssetUrl(room.image);
  const [failedSource, setFailedSource] = useState<string | null>(null);

  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
      {source && failedSource !== source ? (
        <Image
          fill
          unoptimized
          sizes="(min-width: 1280px) 25vw, (min-width: 768px) 50vw, 100vw"
          src={source}
          alt={`Foto kamar ${room.roomNumber}`}
          onError={() => setFailedSource(source)}
          className="h-full w-full object-cover grayscale-[10%] transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 bg-zinc-900 text-zinc-400">
          <Building className="h-7 w-7" aria-hidden="true" />
          <span className="text-xs font-medium">Foto belum tersedia</span>
        </div>
      )}
    </div>
  );
}

function StatusIcon({ status, className = "h-3.5 w-3.5" }: { status: RoomData["status"]; className?: string }) {
  if (status === "AVAILABLE") return <CheckCircle2 className={className} aria-hidden="true" />;
  if (status === "OCCUPIED") return <UserRound className={className} aria-hidden="true" />;
  return <Wrench className={className} aria-hidden="true" />;
}

function PriceRoundingNotice({ value }: { value: string }) {
  const price = parseRupiahInput(value);
  const hint = priceRoundingHint(price);
  if (!hint) return null;
  const suggested = price - hint.down < hint.up - price ? hint.down : hint.up;
  return (
    <p role="status" className="mt-2 rounded-lg border border-amber-700/60 bg-amber-950/40 p-2.5 text-xs leading-5 text-amber-200">
      Harga bukan kelipatan Rp1.000. Saran pembulatan terdekat: <strong>Rp {suggested.toLocaleString("id-ID")}</strong>. Harga tetap bisa disimpan.
    </p>
  );
}

const PRESET_FACILITIES = [
  "AC Inverter",
  "Kamar Mandi Dalam",
  "Water Heater",
  "WiFi 100 Mbps",
  "Kasur Queen Size",
  "Kasur Single Size",
  "Meja & Kursi Kerja",
  "Smart TV 32\"",
  "Lemari Pakaian 2 Pintu",
  "Jendela Luar & Balkon",
  "Listrik Token Mandiri",
];

function isRoomType(value: string): value is RoomData["type"] {
  return value === "Executive" || value === "Deluxe" || value === "Superior" || value === "Standard";
}

function isRoomStatus(value: string): value is RoomData["status"] {
  return value === "AVAILABLE" || value === "OCCUPIED" || value === "MAINTENANCE";
}

export default function AdminKamarPage() {
  const { rooms, tenants, invoices, updateRoomStatus, addRoom, updateRoom, deleteRoom, addMaintenanceLog } = useKost();

  const [searchQuery, setSearchQuery] = useState("");
  const [filterFloor, setFilterFloor] = useState<number | "ALL">("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | RoomData["status"]>("ALL");
  const [viewMode, setViewMode] = useState<RoomViewMode>("cards");
  const [sortKey, setSortKey] = useState<RoomSortKey>("number");

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomData | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [statusUndo, setStatusUndo] = useState<{ roomId: string; roomNumber: string; previousStatus: RoomData["status"]; updateMethod: "status" | "room" } | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<RoomData | null>(null);
  const [maintenanceRoomId, setMaintenanceRoomId] = useState<string | null>(null);
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(new Set());
  const notificationTimeout = useRef<number | null>(null);

  // Maintenance Log Form State
  const [mlogDesc, setMlogDesc] = useState("");
  const [mlogDate, setMlogDate] = useState(new Date().toISOString().split("T")[0]);
  const [mlogCost, setMlogCost] = useState("");
  const [mlogTech, setMlogTech] = useState("");

  // Form States (Used for both Add & Edit)
  const [roomNumber, setRoomNumber] = useState("");
  const [type, setType] = useState<"Executive" | "Deluxe" | "Superior" | "Standard">("Standard");
  const [floor, setFloor] = useState(1);
  const [priceMonthly, setPriceMonthly] = useState("");
  const [size, setSize] = useState("");
  const [selectedFacilities, setSelectedFacilities] = useState<string[]>([]);
  const [customFacility, setCustomFacility] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [status, setStatus] = useState<"AVAILABLE" | "OCCUPIED" | "MAINTENANCE">("AVAILABLE");

  useEffect(() => () => {
    if (notificationTimeout.current !== null) window.clearTimeout(notificationTimeout.current);
  }, []);

  // Quick stats use the actual active tenancy records; status counts remain available for comparison.
  const totalRooms = rooms.length;
  const availableRooms = rooms.filter((r) => r.status === "AVAILABLE").length;
  const occupancy = computeOccupancy(rooms, tenants);
  const occupiedRooms = occupancy.activeOccupied;
  const maintenanceRooms = rooms.filter((r) => r.status === "MAINTENANCE").length;

  // Filtered rooms
  const filteredRooms = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matching = rooms.filter((room) => {
      if (filterFloor !== "ALL" && room.floor !== filterFloor) return false;
      if (filterStatus !== "ALL" && room.status !== filterStatus) return false;
      if (!query) return true;
      return room.roomNumber.toLowerCase().includes(query)
        || room.type.toLowerCase().includes(query)
        || room.tenantName?.toLowerCase().includes(query) === true;
    });
    return sortRooms(matching, sortKey);
  }, [filterFloor, filterStatus, rooms, searchQuery, sortKey]);

  const showNotification = (msg: string, undo?: { roomId: string; roomNumber: string; previousStatus: RoomData["status"]; updateMethod: "status" | "room" }) => {
    if (notificationTimeout.current !== null) window.clearTimeout(notificationTimeout.current);
    setFeedbackMessage(msg);
    setStatusUndo(undo ?? null);
    notificationTimeout.current = window.setTimeout(() => {
      setFeedbackMessage(null);
      setStatusUndo(null);
      notificationTimeout.current = null;
    }, 5000);
  };

  const openAddModal = () => {
    setRoomNumber("");
    setType("Standard");
    setFloor(1);
    setPriceMonthly("");
    setSize("");
    setSelectedFacilities([]);
    setImageUrl("");
    setStatus("AVAILABLE");
    setIsAddModalOpen(true);
  };

  const openEditModal = (room: RoomData) => {
    setEditingRoom(room);
    setRoomNumber(room.roomNumber);
    setType(room.type);
    setFloor(room.floor);
    setPriceMonthly(formatRupiahInput(room.priceMonthly));
    setSize(room.size);
    setSelectedFacilities([...room.facilities]);
    setImageUrl(room.image);
    setStatus(room.status);
  };

  const handleTypeChange = (newType: "Executive" | "Deluxe" | "Superior" | "Standard") => {
    setType(newType);
  };

  const toggleFacility = (facility: string) => {
    setSelectedFacilities((prev) =>
      prev.includes(facility) ? prev.filter((f) => f !== facility) : [...prev, facility]
    );
  };

  const addCustomFacility = () => {
    if (!customFacility.trim()) return;
    if (!selectedFacilities.includes(customFacility.trim())) {
      setSelectedFacilities((prev) => [...prev, customFacility.trim()]);
    }
    setCustomFacility("");
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomNumber.trim()) return;
    if (parseRupiahInput(priceMonthly) < 1) {
      alert("Tarif sewa bulanan harus lebih dari Rp 0.");
      return;
    }

    // Check duplicate roomNumber
    if (rooms.some((r) => r.roomNumber.toLowerCase() === roomNumber.trim().toLowerCase())) {
      alert(`Nomor kamar ${roomNumber} sudah ada. Silakan gunakan nomor lain.`);
      return;
    }

    try {
      await addRoom({
        roomNumber: roomNumber.trim(),
        type,
        floor: Number(floor),
        priceMonthly: parseRupiahInput(priceMonthly),
        size: size.trim(),
        status,
        facilities: selectedFacilities,
        image: imageUrl.trim(),
      });
      setIsAddModalOpen(false);
      showNotification(`Kamar ${roomNumber} berhasil ditambahkan ke sistem!`);
    } catch {
      // API already showed the save error; keep the form open so the user can retry.
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    if (parseRupiahInput(priceMonthly) < 1) {
      alert("Tarif sewa bulanan harus lebih dari Rp 0.");
      return;
    }

    const hasActiveTenant = tenants.some((tenant) => tenant.roomId === editingRoom.id && tenant.status === "ACTIVE");
    if (status === "OCCUPIED" && editingRoom.status !== "OCCUPIED" && !hasActiveTenant) {
      const proceed = window.confirm(`Kamar ${editingRoom.roomNumber} belum memiliki penghuni aktif. Sebaiknya ubah status melalui alur tambah penghuni. Tetap tandai sebagai Terisi?`);
      if (!proceed) return;
    }

    // Check duplicate roomNumber excluding self
    if (
      rooms.some(
        (r) =>
          r.id !== editingRoom.id &&
          r.roomNumber.toLowerCase() === roomNumber.trim().toLowerCase()
      )
    ) {
      alert(`Nomor kamar ${roomNumber} sudah digunakan oleh kamar lain.`);
      return;
    }

    const previousStatus = editingRoom.status;
    try {
      await updateRoom(editingRoom.id, {
        roomNumber: roomNumber.trim(),
        type,
        floor: Number(floor),
        priceMonthly: parseRupiahInput(priceMonthly),
        size: size.trim(),
        status,
        facilities: selectedFacilities,
        image: imageUrl.trim(),
      });
      setEditingRoom(null);
      showNotification(`Informasi Kamar ${roomNumber} berhasil diperbarui!`, status !== previousStatus ? {
        roomId: editingRoom.id,
        roomNumber: roomNumber.trim(),
        previousStatus,
        updateMethod: "room",
      } : undefined);
    } catch {
      // Keep the dialog open so the user can correct the data and retry.
    }
  };

  const handleDeleteRoom = async (room: RoomData) => {
    if (room.status === "OCCUPIED") {
      alert(`Kamar ${room.roomNumber} saat ini masih terisi oleh penghuni (${room.tenantName}). Pindahkan atau selesaikan masa sewa terlebih dahulu.`);
      return;
    }
    setRoomToDelete(room);
  };

  const confirmDeleteRoom = async () => {
    if (!roomToDelete) return;
    const room = roomToDelete;
    try {
      await deleteRoom(room.id);
      setRoomToDelete(null);
      showNotification(`Kamar ${room.roomNumber} telah dihapus.`);
    } catch {
      // API already showed the save error; keep the dialog open for clarity.
    }
  };

  const handleStatusChange = async (room: RoomData, nextStatus: RoomData["status"]) => {
    if (room.status === nextStatus) return;
    const hasActiveTenant = tenants.some((tenant) => tenant.roomId === room.id && tenant.status === "ACTIVE");
    if (nextStatus === "OCCUPIED" && !hasActiveTenant) {
      const proceed = window.confirm(`Kamar ${room.roomNumber} belum memiliki penghuni aktif. Sebaiknya ubah status melalui alur tambah penghuni. Tetap tandai sebagai Terisi?`);
      if (!proceed) return;
    }
    try {
      await updateRoomStatus(room.id, nextStatus);
      showNotification(`Status kamar ${room.roomNumber} diubah menjadi ${ROOM_STATUS_LABEL[nextStatus]}.`, {
        roomId: room.id,
        roomNumber: room.roomNumber,
        previousStatus: room.status,
        updateMethod: "status",
      });
    } catch {
      // The context reports the API error; leave the previous status visible.
    }
  };

  const undoStatusChange = async () => {
    if (!statusUndo) return;
    const undo = statusUndo;
    try {
      if (undo.updateMethod === "status") {
        await updateRoomStatus(undo.roomId, undo.previousStatus);
      } else {
        await updateRoom(undo.roomId, { status: undo.previousStatus });
      }
      showNotification(`Status kamar ${undo.roomNumber} dikembalikan ke ${ROOM_STATUS_LABEL[undo.previousStatus]}.`);
    } catch {
      // The context reports the API error; keep the current status visible.
    }
  };

  const handleAddMaintenanceLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintenanceRoomId || !mlogDesc.trim()) return;
    try {
      await addMaintenanceLog(maintenanceRoomId, {
        date: mlogDate,
        description: mlogDesc.trim(),
        cost: mlogCost !== "" ? parseRupiahInput(mlogCost) : undefined,
        technician: mlogTech.trim() || undefined,
      });
    } catch {
      return;
    }
    const room = rooms.find((r) => r.id === maintenanceRoomId);
    setMaintenanceRoomId(null);
    setMlogDesc("");
    setMlogCost("");
    setMlogTech("");
    showNotification(`Catatan perbaikan untuk Kamar ${room?.roomNumber} berhasil disimpan!`);
  };

  const toggleLogExpanded = (roomId: string) => {
    setExpandedLogs((prev) => {
      const next = new Set(prev);
      if (next.has(roomId)) next.delete(roomId);
      else next.add(roomId);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-800/80">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">
            Denah & Manajemen Kamar
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Kelola data kamar, spesifikasi fasilitas, tarif sewa bulanan, dan status ketersediaan.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="min-h-10 px-3.5 py-2 rounded-lg bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 transition-colors flex items-center justify-center gap-1.5 shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Kamar Baru</span>
        </button>
      </div>

      {/* Notification Toast */}
      {feedbackMessage && (
        <div role="status" aria-live="polite" className="kost-toast animate-fadeIn">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {statusUndo && (
              <button type="button" onClick={() => void undoStatusChange()} className="min-h-10 rounded-md px-3 text-xs font-semibold text-emerald-300 underline underline-offset-2 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                Urungkan
              </button>
            )}
            <button type="button" aria-label="Tutup notifikasi perubahan kamar" onClick={() => { setFeedbackMessage(null); setStatusUndo(null); }} className="grid h-10 w-10 place-items-center rounded-md text-zinc-300 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Stats Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="kost-card p-3.5 rounded-xl bg-zinc-900/30 border border-zinc-800/80">
          <span className="text-xs text-zinc-300 block font-medium">Total Kamar</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold text-white">{totalRooms}</span>
            <span className="text-xs text-zinc-400">Unit</span>
          </div>
        </div>

        <div className="kost-card p-3.5 rounded-xl bg-zinc-900/30 border border-zinc-800/80">
          <span className="text-xs text-emerald-400 block font-medium">Kamar Tersedia</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold text-emerald-400">{availableRooms}</span>
            <span className="text-xs text-zinc-400">Siap huni</span>
          </div>
        </div>

        <div className="kost-card p-3.5 rounded-xl bg-zinc-900/30 border border-zinc-800/80" title="Okupansi dihitung dari kamar dengan penghuni berstatus aktif.">
          <span className="text-xs text-zinc-200 block font-medium">Kamar Terisi (aktif)</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold text-white">{occupiedRooms}</span>
            <span className="text-xs text-zinc-300">({occupancy.rate}% okupansi)</span>
          </div>
          <p className="mt-1 text-xs text-zinc-300">Label status Terisi: {occupancy.statusOccupied} kamar</p>
        </div>

        <div className="kost-card p-3.5 rounded-xl bg-zinc-900/30 border border-zinc-800/80">
          <span className="text-xs text-amber-300 block font-medium">Perbaikan</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-semibold text-amber-300">{maintenanceRooms}</span>
            <span className="text-xs text-zinc-400">Kamar</span>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3 text-sm">
        {/* Search */}
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari no. kamar, tipe, atau penghuni..."
            aria-label="Cari nomor kamar, tipe, atau penghuni"
            className="min-h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-10 pr-3 text-sm text-white placeholder:text-zinc-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
          />
        </div>

        {/* Filter Buttons */}
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Filter lantai" className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950/80 p-1">
            <span className="px-1.5 text-xs font-medium text-zinc-300">Lantai:</span>
            {(["ALL", 1, 2, 3, 4] as const).map((fl) => (
              <button
                type="button"
                key={String(fl)}
                onClick={() => setFilterFloor(fl)}
                aria-pressed={filterFloor === fl}
                className={`min-h-10 rounded px-3 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                  filterFloor === fl
                    ? "bg-zinc-800 text-white font-semibold"
                    : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                }`}
              >
                {fl === "ALL" ? "Semua" : `Lt ${fl}`}
              </button>
            ))}
          </div>

          <div role="group" aria-label="Filter status kamar" className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950/80 p-1">
            {(["ALL", "AVAILABLE", "OCCUPIED", "MAINTENANCE"] as const).map((st) => (
              <button
                type="button"
                key={st}
                onClick={() => setFilterStatus(st)}
                aria-pressed={filterStatus === st}
                className={`min-h-10 rounded px-3 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                  filterStatus === st
                    ? "bg-zinc-800 text-white font-semibold"
                    : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                }`}
              >
                {st === "ALL" ? "Semua" : ROOM_STATUS_LABEL[st]}
              </button>
            ))}
          </div>
        </div>

          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Mode tampilan kamar" className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950/80 p-1">
              <button type="button" aria-pressed={viewMode === "cards"} onClick={() => setViewMode("cards")} className={`inline-flex min-h-10 items-center gap-2 rounded px-3 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${viewMode === "cards" ? "bg-zinc-800 text-white" : "text-zinc-300 hover:bg-zinc-800"}`}>
                <Layers className="h-4 w-4" aria-hidden="true" /> Kartu
              </button>
              <button type="button" aria-pressed={viewMode === "floor"} onClick={() => setViewMode("floor")} className={`inline-flex min-h-10 items-center gap-2 rounded px-3 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${viewMode === "floor" ? "bg-zinc-800 text-white" : "text-zinc-300 hover:bg-zinc-800"}`}>
                <Building className="h-4 w-4" aria-hidden="true" /> Denah
              </button>
            </div>
            <label className="flex min-h-10 items-center gap-2 text-xs font-medium text-zinc-300">
              Urutkan
              <select value={sortKey} onChange={(event) => setSortKey(event.target.value as RoomSortKey)} className="min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400">
                <option value="number">Nomor kamar</option>
                <option value="price">Harga</option>
                <option value="status">Status</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Rooms Grid */}
      {filteredRooms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-700 py-12 text-center">
          <Bed className="mx-auto mb-2 h-8 w-8 text-zinc-400" aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-200">Tidak ada kamar yang sesuai kriteria.</p>
          <p className="mt-1 text-xs text-zinc-300">Coba sesuaikan filter atau tambahkan kamar baru.</p>
        </div>
      ) : viewMode === "floor" ? (
        <div className="space-y-5">
          {groupByFloor(filteredRooms).map((floorGroup) => (
            <section key={floorGroup.floor} aria-labelledby={`floor-${floorGroup.floor}-heading`} className="kost-card rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4">
              <h2 id={`floor-${floorGroup.floor}-heading`} className="mb-3 text-sm font-semibold text-zinc-100">Lantai {floorGroup.floor}</h2>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
                {floorGroup.rooms.map((room) => {
                  const hasActiveTenant = tenants.some((tenant) => tenant.roomId === room.id && tenant.status === "ACTIVE");
                  const needsOccupantWarning = room.status === "OCCUPIED" && !hasActiveTenant;
                  const tone = room.status === "AVAILABLE"
                    ? "border-emerald-800 bg-emerald-950/60 text-emerald-300"
                    : room.status === "OCCUPIED"
                      ? "border-blue-800 bg-blue-950/60 text-blue-200"
                      : "border-amber-800 bg-amber-950/60 text-amber-200";
                  return (
                    <button
                      type="button"
                      key={room.id}
                      onClick={() => openEditModal(room)}
                      aria-label={`Edit kamar ${room.roomNumber}, status ${ROOM_STATUS_LABEL[room.status]}${needsOccupantWarning ? ", terisi tanpa penghuni aktif" : ""}`}
                      className={`flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-center transition-colors hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${tone}`}
                    >
                      <StatusIcon status={room.status} className="h-5 w-5" />
                      <span className="text-base font-semibold">{room.roomNumber}</span>
                      <span className="text-xs font-medium">{ROOM_STATUS_LABEL[room.status]}</span>
                      {needsOccupantWarning && <span className="text-xs font-semibold">Tanpa penghuni</span>}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredRooms.map((room) => {
            const isOccupied = room.status === "OCCUPIED";
            const isAvailable = room.status === "AVAILABLE";
            const hasActiveTenant = tenants.some((tenant) => tenant.roomId === room.id && tenant.status === "ACTIVE");
            const activeTenant = tenants.find((tenant) => tenant.roomId === room.id && tenant.status === "ACTIVE");
            const needsOccupantWarning = isOccupied && !hasActiveTenant;
            const nextInvoice = activeTenant ? nextDueInvoice(invoices, activeTenant.id) : null;
            const today = new Date();
            const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
            const isOverdue = nextInvoice && (nextInvoice.status === "OVERDUE" || nextInvoice.dueDate < todayKey);
            const dueDateLabel = nextInvoice
              ? new Date(`${nextInvoice.dueDate}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" })
              : null;
            const badgeTone = isAvailable
              ? "border-emerald-700/80 bg-emerald-950/90 text-emerald-200"
              : isOccupied
                ? "border-blue-700/80 bg-blue-950/90 text-blue-100"
                : "border-amber-700/80 bg-amber-950/90 text-amber-100";

            return (
              <div
                key={room.id}
                className="kost-card group flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 transition-all hover:border-zinc-700 hover:bg-zinc-900/40"
              >
                <div>
                  {/* Image & Badges */}
                  <div className="relative mb-3">
                    <RoomPhoto room={room} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                    <div className="absolute left-2.5 top-2.5 rounded-md border border-white/15 bg-black/85 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-sm">
                      Kamar {room.roomNumber}
                    </div>

                    <div
                      className={`absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold backdrop-blur-sm ${badgeTone}`}
                    >
                      <StatusIcon status={room.status} />
                      {ROOM_STATUS_LABEL[room.status]}
                    </div>

                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-xs text-white">
                      <span className="font-semibold drop-shadow-sm">{room.type}</span>
                      <span className="text-xs font-medium text-zinc-100 drop-shadow-sm">
                        Lt {room.floor} • {room.size}
                      </span>
                    </div>
                  </div>

                  {/* Price */}
                  <div className="flex items-baseline justify-between border-b border-zinc-800/60 pb-2">
                    <div className="min-w-0">
                      <span className="text-lg font-bold tracking-tight text-zinc-100 sm:text-xl">
                        Rp {room.priceMonthly.toLocaleString("id-ID")}
                      </span>
                      <span className="ml-1 text-xs text-zinc-400">/ bulan</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(room)}
                      aria-label={`Edit kamar ${room.roomNumber}`}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-zinc-800 px-3 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  {/* Occupant Info */}
                  <div className="mt-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-300">Penghuni:</span>
                    {isAvailable ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-100">Siap huni</span>
                        <Link href="/admin/penghuni" aria-label={`Tambah penghuni ke kamar ${room.roomNumber}`} className="inline-flex min-h-10 items-center rounded-md px-2 text-xs font-semibold text-blue-300 underline underline-offset-2 hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400">
                          Tambah penghuni
                        </Link>
                      </div>
                    ) : isOccupied ? (
                      <div className="space-y-1.5">
                        <p className="truncate text-sm font-medium text-zinc-100">{room.tenantName || activeTenant?.fullName || "Penghuni aktif"}</p>
                        {needsOccupantWarning && (
                          <p className="flex items-start gap-1.5 text-xs font-semibold text-amber-300">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> Terisi tanpa penghuni aktif
                          </p>
                        )}
                        {dueDateLabel && (
                          <p className={`text-xs font-medium ${isOverdue ? "text-rose-300" : "text-zinc-300"}`}>
                            {isOverdue ? "Telat" : "Jatuh tempo"} · {dueDateLabel}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-zinc-300">Tidak tersedia selama perbaikan</p>
                    )}
                  </div>

                  {/* Facilities list preview */}
                  <div className="mt-2.5">
                    <span className="mb-1 block text-xs font-semibold text-zinc-300">Fasilitas ({room.facilities.length}):</span>
                    <div className="flex flex-wrap gap-1">
                      {room.facilities.slice(0, 3).map((f, i) => (
                        <span key={i} className="max-w-[140px] truncate rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-200">
                          {f}
                        </span>
                      ))}
                      {room.facilities.length > 3 && (
                        <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-300">
                          +{room.facilities.length - 3} lagi
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Controls: Quick Status & Overflow Actions */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-700 pt-3">
                  <div role="group" aria-label={`Ubah status kamar ${room.roomNumber}`} className="flex min-w-0 flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(room, "AVAILABLE")}
                      disabled={isAvailable}
                      aria-label={`Tandai kamar ${room.roomNumber} ${ROOM_STATUS_LABEL.AVAILABLE}`}
                      aria-pressed={isAvailable}
                      className={`min-h-10 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                        isAvailable
                          ? "border border-emerald-700 bg-emerald-950/60 text-emerald-200"
                          : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      }`}
                    >
                      Tersedia
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(room, "OCCUPIED")}
                      disabled={isOccupied}
                      aria-label={`Tandai kamar ${room.roomNumber} ${ROOM_STATUS_LABEL.OCCUPIED}`}
                      aria-pressed={isOccupied}
                      className={`min-h-10 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                        isOccupied
                          ? "bg-zinc-800 text-white font-medium"
                          : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      }`}
                    >
                      Terisi
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(room, "MAINTENANCE")}
                      disabled={room.status === "MAINTENANCE"}
                      aria-label={`Tandai kamar ${room.roomNumber} ${ROOM_STATUS_LABEL.MAINTENANCE}`}
                      aria-pressed={room.status === "MAINTENANCE"}
                      className={`min-h-10 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                        room.status === "MAINTENANCE"
                          ? "border border-amber-700 bg-amber-950/60 text-amber-200"
                          : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      }`}
                    >
                      Perbaikan
                    </button>
                  </div>

                  <details className="relative shrink-0">
                    <summary aria-label={`Aksi kamar ${room.roomNumber}`} className="flex min-h-10 min-w-10 cursor-pointer list-none items-center justify-center rounded-lg text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 [&::-webkit-details-marker]:hidden">
                      <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                    </summary>
                    <div className="absolute bottom-full right-0 z-20 mb-2 w-52 rounded-xl border border-zinc-700 bg-zinc-950 p-1.5 shadow-xl">
                      {room.status === "MAINTENANCE" && (
                        <button type="button" onClick={() => { setMaintenanceRoomId(room.id); setMlogDate(new Date().toISOString().split("T")[0]); }} aria-label={`Catat perbaikan kamar ${room.roomNumber}`} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400">
                          <Wrench className="h-4 w-4" aria-hidden="true" /> Catat perbaikan
                        </button>
                      )}
                      <button type="button" onClick={() => void handleDeleteRoom(room)} aria-label={`Hapus kamar ${room.roomNumber}`} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-rose-300 hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400">
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Hapus kamar
                      </button>
                    </div>
                  </details>
                </div>

                {/* Maintenance Log */}
                {room.status === "MAINTENANCE" && (room.maintenanceLog?.length ?? 0) > 0 && (
                  <div className="mt-3 border-t border-zinc-800/60 pt-3">
                    <button
                      type="button"
                      onClick={() => toggleLogExpanded(room.id)}
                      aria-label={`${expandedLogs.has(room.id) ? "Tutup" : "Buka"} log perbaikan kamar ${room.roomNumber}`}
                      aria-expanded={expandedLogs.has(room.id)}
                      className="flex min-h-10 items-center gap-2 text-xs font-medium text-zinc-300 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                    >
                      {expandedLogs.has(room.id) ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
                      Log Perbaikan ({room.maintenanceLog!.length})
                    </button>
                    {expandedLogs.has(room.id) && (
                      <div className="mt-2 space-y-2">
                        {room.maintenanceLog!.map((log) => (
                          <div key={log.id} className="space-y-1 rounded-lg border border-zinc-800/60 bg-zinc-950/60 p-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-zinc-300 font-medium">{log.date}</span>
                              {log.cost && <span className="text-amber-400">Rp {log.cost.toLocaleString("id-ID")}</span>}
                            </div>
                            <p className="text-zinc-300">{log.description}</p>
                            {log.technician && <p className="text-zinc-300">Teknisi: {log.technician}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {roomToDelete && (
        <ModalPortal>
          <div className="kost-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div role="alertdialog" aria-modal="true" aria-labelledby="delete-room-title" aria-describedby="delete-room-description" className="kost-modal-card w-full max-w-md rounded-2xl border p-5 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-rose-100 p-2 text-rose-700"><Trash2 className="h-5 w-5" aria-hidden="true" /></div>
                <div>
                  <h2 id="delete-room-title" className="text-base font-semibold text-zinc-900">Hapus kamar {roomToDelete.roomNumber}?</h2>
                  <p id="delete-room-description" className="mt-2 text-sm leading-6 text-zinc-700">Kamar ini akan dihapus dari daftar. Tindakan ini tidak dapat dibatalkan.</p>
                </div>
              </div>
              <div className="kost-modal-actions mt-5 flex flex-wrap justify-end gap-2">
                <button type="button" autoFocus onClick={() => setRoomToDelete(null)} className="min-h-10 rounded-full bg-zinc-100 px-4 text-sm font-medium text-zinc-800 hover:bg-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">Batal</button>
                <button type="button" onClick={() => void confirmDeleteRoom()} className="min-h-10 rounded-full bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500">Hapus kamar {roomToDelete.roomNumber}</button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Tambah Kamar Baru */}
      {isAddModalOpen && (
        <ModalPortal>
        <div className="kost-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
          <div className="kost-modal-card flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-1 py-3">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-white" />
                <h3 className="text-sm font-semibold text-white">Tambah Kamar Baru</h3>
              </div>
              <button type="button" aria-label="Tutup formulir tambah kamar" onClick={() => setIsAddModalOpen(false)} className="grid h-10 w-10 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="min-h-0 flex-1 overflow-y-auto space-y-4 px-1 py-4 text-xs">
              {/* Row 1: Nomor Kamar & Lantai */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Nomor Kamar <span className="text-rose-400">*</span></label>
                  <input
                    type="text"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="Contoh: 105, 204"
                    required
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Lantai Gedung</label>
                  <select
                    value={floor}
                    onChange={(e) => setFloor(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs"
                  >
                    <option value={1}>Lantai 1</option>
                    <option value={2}>Lantai 2</option>
                    <option value={3}>Lantai 3</option>
                    <option value={4}>Lantai 4</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Tipe Kamar & Ukuran */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Tipe Kamar</label>
                  <select
                    value={type}
                    onChange={(e) => { if (isRoomType(e.target.value)) handleTypeChange(e.target.value); }}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs"
                  >
                    <option value="Executive">Executive</option>
                    <option value="Deluxe">Deluxe</option>
                    <option value="Superior">Superior</option>
                    <option value="Standard">Standard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Ukuran / Dimensi</label>
                  <input
                    type="text"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    placeholder="Ukuran kamar"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              {/* Row 3: Tarif Sewa Bulanan */}
              <div>
                <label className="block text-zinc-400 mb-1 font-medium">Tarif Sewa Bulanan (Rp) <span className="text-rose-400">*</span></label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={priceMonthly}
                  onChange={(e) => setPriceMonthly(formatRupiahInput(e.target.value))}
                  required
                  placeholder="1.500.000"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs focus:outline-none focus:border-zinc-500 font-mono"
                />
                <PriceRoundingNotice value={priceMonthly} />
              </div>

              {/* Row 4: Upload Foto Kamar Langsung */}
              <div>
                <label className="block text-zinc-400 mb-1.5 font-medium">
                  Foto Kamar (Upload Langsung dari Perangkat)
                </label>
                <ImageUploader
                  value={imageUrl}
                  onChange={(url) => setImageUrl(url)}
                />
              </div>

              {/* Row 5: Checklist Fasilitas */}
              <div>
                <label className="block text-zinc-400 mb-1.5 font-medium">Pilihan Fasilitas Kamar:</label>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-zinc-900/60 border border-zinc-850">
                  {PRESET_FACILITIES.map((f) => {
                    const isSelected = selectedFacilities.includes(f);
                    return (
                      <button
                        type="button"
                        key={f}
                        onClick={() => toggleFacility(f)}
                        className={`min-h-10 px-2 py-1 rounded text-left text-xs transition-colors flex items-center gap-1.5 ${
                          isSelected
                            ? "bg-zinc-800 text-white font-medium border border-zinc-700"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <div className={`w-3 h-3 rounded flex items-center justify-center ${isSelected ? "bg-white text-black" : "border border-zinc-700"}`}>
                          {isSelected && <Check className="w-2.5 h-2.5" />}
                        </div>
                        <span className="truncate">{f}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tambah fasilitas custom */}
                <div className="flex gap-2 mt-2">
                  <input
                    type="text"
                    value={customFacility}
                    onChange={(e) => setCustomFacility(e.target.value)}
                    placeholder="Tambah fasilitas lain..."
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomFacility();
                      }
                    }}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={addCustomFacility}
                    className="min-h-10 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium"
                  >
                    Tambah
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-zinc-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="min-h-10 px-3.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-10 px-4 py-1.5 rounded-lg bg-white text-zinc-950 font-medium hover:bg-zinc-200 transition-colors"
                >
                  Simpan Kamar
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Modal: Edit Informasi Kamar */}
      {editingRoom && (
        <ModalPortal>
        <div className="kost-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
          <div className="kost-modal-card w-full max-w-lg overflow-y-auto rounded-2xl border shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-zinc-800 mb-4">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-white" />
                <h3 className="text-sm font-semibold text-white">
                  Edit Informasi Kamar {editingRoom.roomNumber}
                </h3>
              </div>
              <button type="button" aria-label={`Tutup edit kamar ${editingRoom.roomNumber}`} onClick={() => setEditingRoom(null)} className="grid h-10 w-10 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 text-xs">
              {/* Row 1: Nomor Kamar, Lantai & Status */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">No. Kamar</label>
                  <input
                    type="text"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Lantai</label>
                  <select
                    value={floor}
                    onChange={(e) => setFloor(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs"
                  >
                    <option value={1}>Lantai 1</option>
                    <option value={2}>Lantai 2</option>
                    <option value={3}>Lantai 3</option>
                    <option value={4}>Lantai 4</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Status</label>
                  <select
                    value={status}
                    onChange={(e) => { if (isRoomStatus(e.target.value)) setStatus(e.target.value); }}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs"
                  >
                    <option value="AVAILABLE">Tersedia</option>
                    <option value="OCCUPIED">Terisi</option>
                    <option value="MAINTENANCE">Perbaikan</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Tipe Kamar & Ukuran */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Tipe Kamar</label>
                  <select
                    value={type}
                    onChange={(e) => { if (isRoomType(e.target.value)) setType(e.target.value); }}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs"
                  >
                    <option value="Executive">Executive</option>
                    <option value="Deluxe">Deluxe</option>
                    <option value="Superior">Superior</option>
                    <option value="Standard">Standard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Ukuran / Dimensi</label>
                  <input
                    type="text"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    placeholder="Ukuran kamar"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              {/* Row 3: Tarif Sewa Bulanan */}
              <div>
                <label className="block text-zinc-400 mb-1 font-medium">Tarif Sewa Bulanan (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={priceMonthly}
                  onChange={(e) => setPriceMonthly(formatRupiahInput(e.target.value))}
                  required
                  placeholder="1.500.000"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs focus:outline-none focus:border-zinc-500 font-mono"
                />
                <PriceRoundingNotice value={priceMonthly} />
              </div>

              {/* Row 4: Upload Foto Kamar Langsung */}
              <div>
                <label className="block text-zinc-400 mb-1.5 font-medium">
                  Foto Kamar (Upload Langsung dari Perangkat)
                </label>
                <ImageUploader
                  value={imageUrl}
                  onChange={(url) => setImageUrl(url)}
                  presetFallback={editingRoom?.image}
                />
              </div>

              {/* Row 5: Checklist Fasilitas */}
              <div>
                <label className="block text-zinc-400 mb-1.5 font-medium">Fasilitas Kamar:</label>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-zinc-900/60 border border-zinc-850">
                  {PRESET_FACILITIES.map((f) => {
                    const isSelected = selectedFacilities.includes(f);
                    return (
                      <button
                        type="button"
                        key={f}
                        onClick={() => toggleFacility(f)}
                        className={`min-h-10 px-2 py-1 rounded text-left text-xs transition-colors flex items-center gap-1.5 ${
                          isSelected
                            ? "bg-zinc-800 text-white font-medium border border-zinc-700"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <div className={`w-3 h-3 rounded flex items-center justify-center ${isSelected ? "bg-white text-black" : "border border-zinc-700"}`}>
                          {isSelected && <Check className="w-2.5 h-2.5" />}
                        </div>
                        <span className="truncate">{f}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tambah fasilitas custom */}
                <div className="flex gap-2 mt-2">
                  <input
                    type="text"
                    value={customFacility}
                    onChange={(e) => setCustomFacility(e.target.value)}
                    placeholder="Tambah fasilitas lain..."
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomFacility();
                      }
                    }}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={addCustomFacility}
                    className="min-h-10 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium"
                  >
                    Tambah
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-zinc-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRoom(null)}
                  className="min-h-10 px-3.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-10 px-4 py-1.5 rounded-lg bg-white text-zinc-950 font-medium hover:bg-zinc-200 transition-colors"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
      {/* Modal: Catat Perbaikan */}
      {maintenanceRoomId && (() => {
        const room = rooms.find((r) => r.id === maintenanceRoomId);
        return (
          <ModalPortal>
          <div className="kost-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
            <div className="kost-modal-card w-full max-w-md overflow-y-auto rounded-2xl border shadow-2xl">
              <div className="flex items-center justify-between pb-3.5 border-b border-zinc-800 mb-4">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-white">Catat Perbaikan — Kamar {room?.roomNumber}</h3>
                </div>
                <button onClick={() => setMaintenanceRoomId(null)} className="text-zinc-500 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddMaintenanceLog} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-400 mb-1 font-medium">Tanggal Perbaikan</label>
                    <input
                      type="date"
                      value={mlogDate}
                      onChange={(e) => setMlogDate(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 mb-1 font-medium">Biaya (Rp, opsional)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={mlogCost}
                      onChange={(e) => setMlogCost(formatRupiahInput(e.target.value))}
                      placeholder="Opsional"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Deskripsi Perbaikan <span className="text-rose-400">*</span></label>
                  <textarea
                    value={mlogDesc}
                    onChange={(e) => setMlogDesc(e.target.value)}
                    rows={3}
                    required
                    placeholder="Contoh: Perbaikan AC, pipa bocor diperbaiki..."
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs resize-none"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1 font-medium">Nama Teknisi (opsional)</label>
                  <input
                    type="text"
                    value={mlogTech}
                    onChange={(e) => setMlogTech(e.target.value)}
                    placeholder="Nama teknisi / vendor"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-xs"
                  />
                </div>
                <div className="pt-3 border-t border-zinc-800 flex justify-end gap-2">
                  <button type="button" onClick={() => setMaintenanceRoomId(null)} className="px-3.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-white">
                    Batal
                  </button>
                  <button type="submit" className="px-4 py-1.5 rounded-lg bg-white text-zinc-950 font-medium hover:bg-zinc-200 transition-colors">
                    Simpan Log
                  </button>
                </div>
              </form>
            </div>
          </div>
          </ModalPortal>
        );
      })()}
    </div>
  );
}

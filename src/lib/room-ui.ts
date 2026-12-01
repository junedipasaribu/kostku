export type RoomStatusValue = "AVAILABLE" | "OCCUPIED" | "MAINTENANCE";

/** Single source of UI labels for room status. DB/API enum values are unchanged. */
export const ROOM_STATUS_LABEL: Record<RoomStatusValue, string> = {
  AVAILABLE: "Tersedia",
  OCCUPIED: "Terisi",
  MAINTENANCE: "Perbaikan",
};

export function roomStatusLabel(status: string): string {
  return status in ROOM_STATUS_LABEL ? ROOM_STATUS_LABEL[status as RoomStatusValue] : status;
}

interface OccupancyRoom {
  id: string;
  status: RoomStatusValue;
}
interface OccupancyTenant {
  roomId: string;
  status: "ACTIVE" | "ENDED";
}

export interface OccupancySummary {
  total: number;
  /** Rooms with status OCCUPIED (what the old UI counted). */
  statusOccupied: number;
  /** Rooms that have at least one ACTIVE tenant. */
  activeOccupied: number;
  /** Rooms marked OCCUPIED but without an active tenant. */
  occupiedWithoutTenantIds: string[];
  /** Occupancy percentage based on active tenants. */
  rate: number;
  /** Occupancy percentage based on room status only. */
  statusRate: number;
}

export function computeOccupancy(rooms: OccupancyRoom[], tenants: OccupancyTenant[]): OccupancySummary {
  const activeRoomIds = new Set(tenants.filter((t) => t.status === "ACTIVE").map((t) => t.roomId));
  const total = rooms.length;
  const statusOccupied = rooms.filter((r) => r.status === "OCCUPIED").length;
  const activeOccupied = rooms.filter((r) => activeRoomIds.has(r.id)).length;
  const occupiedWithoutTenantIds = rooms
    .filter((r) => r.status === "OCCUPIED" && !activeRoomIds.has(r.id))
    .map((r) => r.id);
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  return {
    total,
    statusOccupied,
    activeOccupied,
    occupiedWithoutTenantIds,
    rate: pct(activeOccupied),
    statusRate: pct(statusOccupied),
  };
}

export interface PriceRoundingHint {
  down: number;
  up: number;
}

/** Non-blocking hint: returns null when the price is a multiple of 1.000 (or not a positive integer). */
export function priceRoundingHint(price: number): PriceRoundingHint | null {
  if (!Number.isFinite(price) || price < 1 || price % 1000 === 0) return null;
  const down = Math.floor(price / 1000) * 1000;
  const up = down + 1000;
  return { down: down > 0 ? down : up, up };
}

export type RoomSortKey = "number" | "price" | "status";

const STATUS_ORDER: Record<RoomStatusValue, number> = { AVAILABLE: 0, OCCUPIED: 1, MAINTENANCE: 2 };

interface SortableRoom {
  roomNumber: string;
  priceMonthly: number;
  status: RoomStatusValue;
}

export function isRoomSortKey(value: unknown): value is RoomSortKey {
  return value === "number" || value === "price" || value === "status";
}

/** Returns a new sorted array; room number compares numerically where possible. */
export function sortRooms<T extends SortableRoom>(rooms: T[], key: RoomSortKey): T[] {
  const byNumber = (a: T, b: T) =>
    a.roomNumber.localeCompare(b.roomNumber, "id", { numeric: true, sensitivity: "base" });
  const copy = [...rooms];
  if (key === "price") return copy.sort((a, b) => a.priceMonthly - b.priceMonthly || byNumber(a, b));
  if (key === "status") return copy.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || byNumber(a, b));
  return copy.sort(byNumber);
}

/** Groups rooms by floor (ascending), keeping the incoming order inside each floor. */
export function groupByFloor<T extends { floor: number }>(rooms: T[]): { floor: number; rooms: T[] }[] {
  const map = new Map<number, T[]>();
  for (const room of rooms) map.set(room.floor, [...(map.get(room.floor) ?? []), room]);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([floor, list]) => ({ floor, rooms: list }));
}

interface DueInvoice {
  tenantId: string;
  dueDate: string;
  status: "UNPAID" | "PENDING_VERIFICATION" | "PAID" | "OVERDUE";
}

/** Earliest unpaid invoice of a tenant (from data already loaded), or null. */
export function nextDueInvoice<T extends DueInvoice>(invoices: T[], tenantId: string): T | null {
  const open = invoices.filter((i) => i.tenantId === tenantId && (i.status === "UNPAID" || i.status === "OVERDUE"));
  if (open.length === 0) return null;
  return open.reduce((a, b) => (a.dueDate <= b.dueDate ? a : b));
}

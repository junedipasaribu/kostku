import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/room-ui.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("status labels use one consistent set", () => {
  assert.equal(lib.roomStatusLabel("AVAILABLE"), "Tersedia");
  assert.equal(lib.roomStatusLabel("OCCUPIED"), "Terisi");
  assert.equal(lib.roomStatusLabel("MAINTENANCE"), "Perbaikan");
  assert.equal(lib.roomStatusLabel("UNKNOWN"), "UNKNOWN");
});

test("occupancy counts active tenants and flags occupied rooms without tenant", () => {
  const rooms = [
    { id: "a", status: "OCCUPIED" },
    { id: "b", status: "OCCUPIED" },
    { id: "c", status: "AVAILABLE" },
    { id: "d", status: "MAINTENANCE" },
  ];
  const tenants = [
    { roomId: "a", status: "ACTIVE" },
    { roomId: "b", status: "ENDED" },
  ];
  const result = lib.computeOccupancy(rooms, tenants);
  assert.equal(result.statusOccupied, 2);
  assert.equal(result.activeOccupied, 1);
  assert.deepEqual(result.occupiedWithoutTenantIds, ["b"]);
  assert.equal(result.rate, 25);
  assert.equal(result.statusRate, 50);
  assert.equal(lib.computeOccupancy([], []).rate, 0);
});

test("price rounding hint only appears for non-multiples of 1000", () => {
  assert.equal(lib.priceRoundingHint(1500000), null);
  assert.equal(lib.priceRoundingHint(0), null);
  assert.deepEqual(lib.priceRoundingHint(1500001), { down: 1500000, up: 1501000 });
  assert.deepEqual(lib.priceRoundingHint(19500001), { down: 19500000, up: 19501000 });
  assert.deepEqual(lib.priceRoundingHint(500), { down: 1000, up: 1000 });
});

test("sortRooms sorts by number (numeric), price and status without mutating input", () => {
  const rooms = [
    { roomNumber: "101", priceMonthly: 2000, status: "MAINTENANCE" },
    { roomNumber: "20", priceMonthly: 1000, status: "OCCUPIED" },
    { roomNumber: "3", priceMonthly: 3000, status: "AVAILABLE" },
  ];
  assert.deepEqual(lib.sortRooms(rooms, "number").map((r) => r.roomNumber), ["3", "20", "101"]);
  assert.deepEqual(lib.sortRooms(rooms, "price").map((r) => r.roomNumber), ["20", "101", "3"]);
  assert.deepEqual(lib.sortRooms(rooms, "status").map((r) => r.roomNumber), ["3", "20", "101"]);
  assert.equal(rooms[0].roomNumber, "101");
  assert.equal(lib.isRoomSortKey("price"), true);
  assert.equal(lib.isRoomSortKey("x"), false);
});

test("groupByFloor groups ascending", () => {
  const groups = lib.groupByFloor([
    { floor: 2, n: "a" },
    { floor: 1, n: "b" },
    { floor: 2, n: "c" },
  ]);
  assert.deepEqual(groups.map((g) => [g.floor, g.rooms.map((r) => r.n)]), [[1, ["b"]], [2, ["a", "c"]]]);
});

test("nextDueInvoice returns earliest unpaid/overdue invoice of the tenant", () => {
  const invoices = [
    { tenantId: "t1", dueDate: "2026-06-05", status: "PAID" },
    { tenantId: "t1", dueDate: "2026-07-05", status: "UNPAID" },
    { tenantId: "t1", dueDate: "2026-06-20", status: "OVERDUE" },
    { tenantId: "t2", dueDate: "2026-01-01", status: "OVERDUE" },
  ];
  assert.equal(lib.nextDueInvoice(invoices, "t1").dueDate, "2026-06-20");
  assert.equal(lib.nextDueInvoice(invoices, "t3"), null);
});

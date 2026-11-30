-- DATA DEMO KOSTKU
-- Aman dijalankan ulang: record contoh yang sudah ada tidak digandakan.
-- Tidak membuat akun login dan tidak mengubah konfigurasi kost yang sudah diisi.
BEGIN;

INSERT INTO "BuildingConfig" (
  "id", "name", "tagline", "address", "ownerName", "ownerPhone",
  "bankName", "bankAccount", "bankHolder", "qrisUrl", "rules",
  "sharedFacilities", "updatedAt"
) VALUES (
  'default', 'Kost Contoh (DEMO)', 'Data contoh untuk uji coba aplikasi',
  'Alamat contoh (data demo)', 'Pengelola Contoh', '',
  '', '', '', NULL,
  ARRAY['Data contoh; sesuaikan aturan kost.']::text[],
  ARRAY['WiFi', 'Area parkir']::text[], NOW()
) ON CONFLICT ("id") DO NOTHING;

INSERT INTO "Room" (
  "id", "roomNumber", "type", "priceMonthly", "status", "size", "floor",
  "facilities", "description", "images", "createdAt", "updatedAt"
) VALUES
  ('seed_demo_room_101', 'DEMO-101', 'Standard', 1250000, 'OCCUPIED', '3 x 3 m', 1,
   ARRAY['Kasur', 'Lemari']::text[], 'Data kamar contoh (DEMO)', ARRAY[]::text[], NOW(), NOW()),
  ('seed_demo_room_102', 'DEMO-102', 'Deluxe', 1850000, 'OCCUPIED', '3,5 x 4 m', 1,
   ARRAY['AC', 'Kamar mandi dalam', 'WiFi']::text[], 'Data kamar contoh (DEMO)', ARRAY[]::text[], NOW(), NOW()),
  ('seed_demo_room_103', 'DEMO-103', 'Standard', 1250000, 'AVAILABLE', '3 x 3 m', 2,
   ARRAY['Kasur', 'Lemari']::text[], 'Data kamar contoh (DEMO)', ARRAY[]::text[], NOW(), NOW()),
  ('seed_demo_room_104', 'DEMO-104', 'Superior', 1550000, 'MAINTENANCE', '3 x 3,5 m', 2,
   ARRAY['AC', 'WiFi']::text[], 'Data kamar contoh (DEMO)', ARRAY[]::text[], NOW(), NOW())
ON CONFLICT ("roomNumber") DO NOTHING;

INSERT INTO "Tenant" (
  "id", "legacyId", "roomId", "fullName", "phone", "startDate", "endDate",
  "depositAmount", "depositStatus", "status", "createdAt", "updatedAt"
)
SELECT 'seed_demo_tenant_101', 'seed-demo-tenant-101', r."id",
       'Penghuni Contoh 1', '0000000001', '2026-10-05T00:00:00Z', '2026-11-05T00:00:00Z',
       1000000, 'HELD', 'ACTIVE', NOW(), NOW()
FROM "Room" r WHERE r."roomNumber" = 'DEMO-101'
ON CONFLICT ("legacyId") DO NOTHING;

INSERT INTO "Tenant" (
  "id", "legacyId", "roomId", "fullName", "phone", "startDate", "endDate",
  "depositAmount", "depositStatus", "status", "createdAt", "updatedAt"
)
SELECT 'seed_demo_tenant_102', 'seed-demo-tenant-102', r."id",
       'Penghuni Contoh 2', '0000000002', '2026-10-15T00:00:00Z', '2026-11-15T00:00:00Z',
       1500000, 'HELD', 'ACTIVE', NOW(), NOW()
FROM "Room" r WHERE r."roomNumber" = 'DEMO-102'
ON CONFLICT ("legacyId") DO NOTHING;

UPDATE "Room" r SET "status" = 'OCCUPIED', "updatedAt" = NOW()
WHERE r."roomNumber" IN ('DEMO-101', 'DEMO-102')
  AND EXISTS (SELECT 1 FROM "Tenant" t WHERE t."roomId" = r."id" AND t."status" = 'ACTIVE');

-- Tagihan November 2026 untuk dua contoh penghuni.
INSERT INTO "Invoice" (
  "id", "invoiceNumber", "tenantId", "roomId", "periodMonth", "periodYear",
  "amount", "dueDate", "status", "notes", "createdAt", "updatedAt"
)
SELECT 'seed_demo_invoice_101_202611', 'DEMO-INV-101-202611', t."id", r."id",
       11, 2026, r."priceMonthly", '2026-11-05T00:00:00Z', 'UNPAID',
       'DATA DEMO — bukan tagihan pembayaran nyata', NOW(), NOW()
FROM "Tenant" t JOIN "Room" r ON r."id" = t."roomId"
WHERE t."legacyId" = 'seed-demo-tenant-101'
  AND NOT EXISTS (
    SELECT 1 FROM "Invoice" i WHERE i."tenantId" = t."id" AND i."periodMonth" = 11 AND i."periodYear" = 2026
  );

INSERT INTO "Invoice" (
  "id", "invoiceNumber", "tenantId", "roomId", "periodMonth", "periodYear",
  "amount", "dueDate", "paidAt", "status", "paymentMethod", "notes", "createdAt", "updatedAt"
)
SELECT 'seed_demo_invoice_101_202610', 'DEMO-INV-101-202610', t."id", r."id",
       10, 2026, r."priceMonthly", '2026-10-05T00:00:00Z', '2026-10-05T00:00:00Z',
       'PAID', 'Contoh (DEMO)', 'DATA DEMO — pembayaran ini tidak nyata', NOW(), NOW()
FROM "Tenant" t JOIN "Room" r ON r."id" = t."roomId"
WHERE t."legacyId" = 'seed-demo-tenant-101'
  AND NOT EXISTS (
    SELECT 1 FROM "Invoice" i WHERE i."tenantId" = t."id" AND i."periodMonth" = 10 AND i."periodYear" = 2026
  );

INSERT INTO "Invoice" (
  "id", "invoiceNumber", "tenantId", "roomId", "periodMonth", "periodYear",
  "amount", "dueDate", "status", "notes", "createdAt", "updatedAt"
)
SELECT 'seed_demo_invoice_102_202611', 'DEMO-INV-102-202611', t."id", r."id",
       11, 2026, r."priceMonthly", '2026-11-15T00:00:00Z', 'UNPAID',
       'DATA DEMO — bukan tagihan pembayaran nyata', NOW(), NOW()
FROM "Tenant" t JOIN "Room" r ON r."id" = t."roomId"
WHERE t."legacyId" = 'seed-demo-tenant-102'
  AND NOT EXISTS (
    SELECT 1 FROM "Invoice" i WHERE i."tenantId" = t."id" AND i."periodMonth" = 11 AND i."periodYear" = 2026
  );

INSERT INTO "Expense" (
  "id", "category", "description", "amount", "expenseDate", "createdAt", "updatedAt"
)
SELECT 'seed_demo_expense_202611', 'Listrik', 'DATA DEMO — Token listrik November 2026',
       350000, '2026-11-01T00:00:00Z', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Expense" WHERE "id" = 'seed_demo_expense_202611');

INSERT INTO "Complaint" (
  "id", "tenantId", "roomId", "title", "description", "status", "createdAt", "updatedAt"
)
SELECT 'seed_demo_complaint_101', t."id", r."id",
       'DATA DEMO — Pemeriksaan fasilitas kamar',
       'Contoh komplain untuk melihat alur penanganan di dashboard admin.',
       'OPEN', NOW(), NOW()
FROM "Tenant" t JOIN "Room" r ON r."id" = t."roomId"
WHERE t."legacyId" = 'seed-demo-tenant-101'
  AND NOT EXISTS (SELECT 1 FROM "Complaint" WHERE "id" = 'seed_demo_complaint_101');

INSERT INTO "RoomMaintenanceLog" (
  "id", "roomId", "date", "description", "cost", "technician", "createdAt"
)
SELECT 'seed_demo_maintenance_104', r."id", NOW(), 'DATA DEMO — Pemeriksaan AC',
       0, 'Teknisi Contoh', NOW()
FROM "Room" r WHERE r."roomNumber" = 'DEMO-104'
  AND NOT EXISTS (SELECT 1 FROM "RoomMaintenanceLog" WHERE "id" = 'seed_demo_maintenance_104');

COMMIT;

-- Verifikasi ringkas setelah COMMIT:
SELECT "roomNumber", "status", "priceMonthly" FROM "Room" WHERE "roomNumber" LIKE 'DEMO-%' ORDER BY "roomNumber";
SELECT "fullName", "legacyId", "status" FROM "Tenant" WHERE "legacyId" LIKE 'seed-demo-%' ORDER BY "legacyId";
SELECT "invoiceNumber", "periodMonth", "periodYear", "amount", "status" FROM "Invoice" WHERE "invoiceNumber" LIKE 'DEMO-%' ORDER BY "invoiceNumber";

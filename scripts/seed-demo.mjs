import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

if (process.env.KOSTKU_SEED_DEMO !== "YES") {
  console.error("Seed dibatalkan. Set KOSTKU_SEED_DEMO=YES untuk mengonfirmasi.");
  process.exitCode = 1;
} else if (
  process.env.NODE_ENV === "production" &&
  process.env.KOSTKU_ALLOW_PRODUCTION_DEMO_SEED !== "YES"
) {
  console.error("Seed demo ke production ditolak. Set KOSTKU_ALLOW_PRODUCTION_DEMO_SEED=YES hanya jika benar-benar ingin memasukkan data contoh.");
  process.exitCode = 1;
} else {
  try {
    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const previousMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const nextMonthDue = new Date(Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth(), 10));
    const previousMonthDue = new Date(Date.UTC(previousMonth.getUTCFullYear(), previousMonth.getUTCMonth(), 10));

    await prisma.$transaction(async (tx) => {
      await tx.buildingConfig.upsert({
        where: { id: "default" },
        update: {},
        create: {
          id: "default",
          name: "Kost Contoh (DEMO)",
          tagline: "Data contoh untuk uji coba aplikasi",
          address: "Alamat contoh — ganti melalui Pengaturan Kost",
          ownerName: "Pengelola Contoh",
          ownerPhone: "",
          bankName: "",
          bankAccount: "",
          bankHolder: "",
          rules: ["Data contoh; ubah aturan sesuai kebutuhan."],
          sharedFacilities: ["WiFi", "Area parkir"],
        },
      });

      const roomSpecs = [
        { roomNumber: "DEMO-101", type: "Standard", priceMonthly: 1_250_000, floor: 1, size: "3 x 3 m", status: "OCCUPIED", facilities: ["Kasur", "Lemari"] },
        { roomNumber: "DEMO-102", type: "Deluxe", priceMonthly: 1_850_000, floor: 1, size: "3,5 x 4 m", status: "OCCUPIED", facilities: ["AC", "Kamar mandi dalam", "WiFi"] },
        { roomNumber: "DEMO-103", type: "Standard", priceMonthly: 1_250_000, floor: 2, size: "3 x 3 m", status: "AVAILABLE", facilities: ["Kasur", "Lemari"] },
        { roomNumber: "DEMO-104", type: "Superior", priceMonthly: 1_550_000, floor: 2, size: "3 x 3,5 m", status: "MAINTENANCE", facilities: ["AC", "WiFi"] },
      ];

      const rooms = {};
      for (const room of roomSpecs) {
        rooms[room.roomNumber] = await tx.room.upsert({
          where: { roomNumber: room.roomNumber },
          update: {},
          create: { ...room, status: room.status, images: [] },
        });
      }

      const tenantSpecs = [
        { legacyId: "seed-demo-tenant-001", fullName: "Penghuni Contoh 1", phone: "0000000001", roomNumber: "DEMO-101", depositAmount: 1_000_000 },
        { legacyId: "seed-demo-tenant-002", fullName: "Penghuni Contoh 2", phone: "0000000002", roomNumber: "DEMO-102", depositAmount: 1_500_000 },
      ];
      const tenants = {};
      for (const tenant of tenantSpecs) {
        tenants[tenant.legacyId] = await tx.tenant.upsert({
          where: { legacyId: tenant.legacyId },
          update: {},
          create: {
            legacyId: tenant.legacyId,
            roomId: rooms[tenant.roomNumber].id,
            fullName: tenant.fullName,
            phone: tenant.phone,
            startDate: previousMonthDue,
            depositAmount: tenant.depositAmount,
            depositStatus: "HELD",
            status: "ACTIVE",
          },
        });
      }

      const nextMonthKey = `${nextMonth.getUTCFullYear()}${String(nextMonth.getUTCMonth() + 1).padStart(2, "0")}`;
      const previousMonthKey = `${previousMonth.getUTCFullYear()}${String(previousMonth.getUTCMonth() + 1).padStart(2, "0")}`;
      for (const tenant of tenantSpecs) {
        const tenantRecord = tenants[tenant.legacyId];
        const room = rooms[tenant.roomNumber];
        await tx.invoice.upsert({
          where: { tenantId_periodMonth_periodYear: { tenantId: tenantRecord.id, periodMonth: nextMonth.getUTCMonth() + 1, periodYear: nextMonth.getUTCFullYear() } },
          update: {},
          create: {
            invoiceNumber: `DEMO-${tenant.legacyId}-${nextMonthKey}`,
            tenantId: tenantRecord.id,
            roomId: room.id,
            periodMonth: nextMonth.getUTCMonth() + 1,
            periodYear: nextMonth.getUTCFullYear(),
            amount: room.priceMonthly,
            dueDate: nextMonthDue,
            status: "UNPAID",
            notes: "DATA DEMO — bukan tagihan pembayaran nyata",
          },
        });
      }

      const paidTenant = tenants["seed-demo-tenant-001"];
      const paidRoom = rooms["DEMO-101"];
      await tx.invoice.upsert({
        where: { tenantId_periodMonth_periodYear: { tenantId: paidTenant.id, periodMonth: previousMonth.getUTCMonth() + 1, periodYear: previousMonth.getUTCFullYear() } },
        update: {},
        create: {
          invoiceNumber: `DEMO-${paidTenant.legacyId}-${previousMonthKey}`,
          tenantId: paidTenant.id,
          roomId: paidRoom.id,
          periodMonth: previousMonth.getUTCMonth() + 1,
          periodYear: previousMonth.getUTCFullYear(),
          amount: paidRoom.priceMonthly,
          dueDate: previousMonthDue,
          paidAt: previousMonthDue,
          status: "PAID",
          paymentMethod: "Contoh (DEMO)",
          notes: "DATA DEMO — pembayaran ini tidak nyata",
        },
      });

      const expenseDescription = `DATA DEMO — Token listrik ${nextMonthKey}`;
      if (!(await tx.expense.findFirst({ where: { description: expenseDescription }, select: { id: true } }))) {
        await tx.expense.create({ data: { category: "Listrik", description: expenseDescription, amount: 350_000, expenseDate: now } });
      }

      const complaintTitle = "DATA DEMO — Pemeriksaan fasilitas kamar";
      if (!(await tx.complaint.findFirst({ where: { tenantId: paidTenant.id, title: complaintTitle }, select: { id: true } }))) {
        await tx.complaint.create({
          data: {
            tenantId: paidTenant.id,
            roomId: paidRoom.id,
            title: complaintTitle,
            description: "Contoh komplain untuk melihat alur penanganan di dashboard admin.",
            status: "OPEN",
          },
        });
      }

      const maintenanceDescription = "DATA DEMO — Pemeriksaan AC";
      if (!(await tx.roomMaintenanceLog.findFirst({ where: { roomId: rooms["DEMO-104"].id, description: maintenanceDescription }, select: { id: true } }))) {
        await tx.roomMaintenanceLog.create({
          data: { roomId: rooms["DEMO-104"].id, description: maintenanceDescription, date: now, cost: 0, technician: "Teknisi Contoh" },
        });
      }
    });

    console.log("Data contoh Kostku berhasil ditambahkan atau sudah ada. Semua record ditandai DEMO.");
  } catch (error) {
    console.error("Seed data contoh gagal:", error instanceof Error ? error.message : "kesalahan tidak diketahui");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

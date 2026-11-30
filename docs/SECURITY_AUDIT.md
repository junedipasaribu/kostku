# Audit Keamanan Kostku

Branch: `security/audit-fixes` (dari `dev`). Semua perubahan backward-compatible; tidak ada migrasi dijalankan ke DB nyata. File `.env` tidak dibaca.

Ringkasan: 0 Critical, 0 High (kode aplikasi), 5 Medium, 9 Low/Info. Kode aplikasi sudah cukup ketat (scrypt + timingSafeEqual, sesi token acak ber-hash SHA-256, cookie HttpOnly/SameSite=Strict, cek Origin pada semua endpoint non-GET, RBAC di tiap handler, filter tenantId pada data penghuni, upload dengan magic-byte, bukti bayar di balik auth).

## Temuan

| ID | Severity | Lokasi | Temuan & dampak | Status | Verifikasi |
|---|---|---|---|---|---|
| A-01 | Medium | `next.config.ts` | Tidak ada CSP, HSTS, COOP; header `X-Powered-By` aktif. XSS/clickjacking/downgrade lebih mudah dieksploitasi bila ada celah lain. | **Fixed**: CSP (script-src `'unsafe-inline'` karena bootstrap Next, tanpa nonce), `frame-ancestors 'none'`, `object-src 'none'`, `base-uri`, `form-action`; HSTS (produksi, tanpa includeSubDomains); COOP; `poweredByHeader:false`. | `curl -I` ke produksi setelah deploy; periksa halaman `/`, `/login`, `/admin` tidak error di console. |
| I-01 | Medium | `api/admin/operations/route.ts` (`room.create`, `room.update`, `building.update`) | URL foto kamar dan `qrisUrl` menerima string bebas (`javascript:`, `data:`, `//host`, tracking pixel http). Dirender sebagai `<img src>` di halaman publik. | **Fixed**: `safeAssetUrl()` di `src/lib/safe-values.ts` hanya mengizinkan path `/â€¦` atau `https://`. Catatan kompatibilitas: data lama berskema `http://` akan ditolak saat disimpan ulang (tampil tetap). | `npm test` (tests/safe-values.test.mjs). |
| I-02 | Low | `admin/page.tsx`, `portal/portal-shell.tsx` | Nomor telepon dari DB disisipkan ke path `wa.me/` tanpa sanitasi (karakter `/`, `?`, `#` dapat membelokkan link). | **Fixed**: hanya digit. (`api/public/site` sudah memfilter.) | Baca diff. |
| R-01 | Medium | `api/admin/tenant-users/route.ts` POST | Akun penghuni dapat dibuat ke kamar yang sudah punya penghuni ACTIVE (data okupansi ganda); `/api/admin/tenants` sudah menolak tetapi route ini tidak. | **Mitigated**: cek dalam transaksi, respons 409. Race dua request serentak tetap mungkin (Prisma tidak mendukung partial unique index; butuh SQL manual `CREATE UNIQUE INDEX ... WHERE status='ACTIVE'`, dicatat di bagian operator). | Buat 2 akun ke kamar sama â†’ 409. |
| D-01 | Low | `prisma/schema.prisma` | Index hilang: `Invoice(status,dueDate)`, `Invoice(roomId)`, `Tenant(roomId,status)`, `Complaint(tenantId,createdAt)`, `Complaint(roomId)`. Query hitung/hapus kamar dan daftar tagihan jadi seq scan saat data tumbuh. | **Fixed** (aditif; dibuat saat `prisma db push` di deploy; tanpa kehilangan data). | `npx prisma validate`. |
| S-01 | Low | `lib/auth.ts` `createSession` | Sesi kedaluwarsa tidak pernah dihapus (tabel `Session` tumbuh tanpa batas). | **Fixed**: purge sesi expired saat login (memakai index `expiresAt`). | Baca diff. |
| O-01 | Low | `api/admin/operations` `maintenance.create` | `roomId` tak dikenal memicu error FK P2003 â†’ 500. | **Fixed**: dipetakan ke 404. | Baca diff. |
| X-01 | Medium | `Dockerfile`, tidak ada `.dockerignore` | `COPY . .` memasukkan `.env`, `.git`, upload ke build context/layer builder. | **Fixed**: `.dockerignore` ditambahkan; `HEALTHCHECK` ditambahkan ke Dockerfile. | `docker build` (tidak dijalankan di sini: Docker tidak dipakai). |
| X-02 | Low | `docker-compose.prod.yml` | Container app tanpa healthcheck dan tanpa `no-new-privileges`. Port app sudah `127.0.0.1:3002` (benar), Postgres tidak dipublish (benar). | **Fixed**. | `docker compose ps` â†’ healthy. |
| X-03 | Medium | `nginx/kostku.conf`, `apache/kostku.conf` | `X-Forwarded-For` ditambahkan (`$proxy_add_x_forwarded_for`, dapat dipalsukan); tanpa timeout klien; Apache tanpa `X-Forwarded-Proto`. Pembatas login memakai `X-Real-IP` (sudah ditimpa proxy). | **Fixed** di file repo (XFF ditimpa, timeout, `server_tokens off`, ServerSignature off). **Harus diterapkan manual ke server** (lihat bawah). | `nginx -t` lalu reload. |
| G-01 | Medium | `.github/workflows/deploy.yml` | Job deploy tanpa `permissions` eksplisit (default token luas); `DB_PASSWORD` di-interpolasi langsung ke skrip shell (karakter khusus dapat merusak/menyisipkan perintah); `.env` remote dibuat dengan umask default; tidak ada `concurrency` (dua deploy bisa tumpang tindih). | **Fixed**: `permissions: contents: read`, `DB_PASSWORD` lewat `envs`, `umask 077`, `concurrency`. | Jalankan workflow di branch uji. |
| G-02 | Medium | `deploy.yml` | Push ke `dev` juga membangun dan mendeploy tag `latest` ke produksi; action memakai tag mutable (`@v4`, `@v5`, `appleboy/*@v1.0.3`, `tailscale@v2`); `npx --yes prisma@6.19.3 db push` mengunduh dari npm saat deploy. | **Not fixed**: mengubah alur rilis (keputusan produk); pin SHA butuh lookup SHA yang valid. Rekomendasi: deploy hanya dari `main`, pin SHA, bundel Prisma CLI di image. | - |
| AU-01 | Low | `api/auth/login` + `lib/login-rate-limit.ts` | Rate limit hanya per-IP, di memori (reset saat restart, tidak dibagi antar replika). Tidak ada limit per-akun. | **Not fixed**: limit per-akun memungkinkan penyerang mengunci akun korban (DoS); satu replika saja. Hash scrypt tetap memperlambat brute force. | - |
| AU-02 | Info | `lib/auth.ts` | Cookie `secure` bergantung `NODE_ENV=production` (sudah diset di compose). Sesi 12 jam, token 256-bit, logout menghapus sesi, ganti password/nonaktif menghapus semua sesi. Tidak ada endpoint reset password mandiri (reset lewat admin). Tidak ada user enumeration (pesan sama + dummy hash). | OK, tanpa perubahan. | - |
| U-01 | Info | `api/upload`, `api/portal/invoices/[id]/payment` | Magic-byte + cek MIME + nama UUID + 5MB; bukti bayar disajikan lewat route ber-auth dengan cek kepemilikan (tidak ada IDOR); `nosniff`. Batas ukuran via `Content-Length` bisa dilewati chunked, ditahan `client_max_body_size 6m` di proxy. Tidak ada upload KTP (hanya nomor KTP teks, hanya dikembalikan ke admin). | OK / Mitigated oleh proxy. | - |
| Q-01 | Low | `schema.prisma` | Uang disimpan sebagai `Float`; rawan pembulatan. Tidak diubah (perubahan tipe kolom = migrasi data). Nilai dibatasi â‰¤ 1 miliar & â‰¥ 0. | **Not fixed**: butuh migrasi ke `Decimal`/integer rupiah terencana. | - |
| Q-02 | Low | `operations` `room.update`/`room.status` | Admin bisa menandai kamar AVAILABLE walau ada penghuni aktif. Itu perilaku bisnis sah (override manual), tidak diubah. Pembuatan tagihan memakai unique `(tenantId, bulan, tahun)` sehingga aman dari duplikat saat race. Verifikasi pembayaran memakai `updateMany` bersyarat status (idempoten). | OK. | - |
| P-01 | Info | Seluruh `src` | Tidak ada `dangerouslySetInnerHTML`, `$queryRaw`, redirect dari input, fetch ke URL input (SSRF), atau path dari input (nama file di-regex ketat). Tidak ada cron/endpoint debug/seed terekspos; `seed-demo` menolak produksi tanpa dua flag eksplisit dan tidak membuat akun. Tidak ada secret hardcoded di source/riwayat git (`.env` tidak pernah dikomit; `DUMMY_PASSWORD_HASH` hanya hash dummy). | OK. | `git log --all -- .env` kosong. |
| DEP-01 | Info | `package-lock.json` | `npm audit --omit=dev`: 0 kerentanan (runtime). `npm audit`: 12 (dev-only: prisma CLI, typescript-eslint, zod, minimatch). `npm audit fix` (tanpa force) menaikkan transitive dev (lockfile saja). Sisanya (prisma CLI â†’ v7, major) **Not fixed** sesuai aturan. | Sebagian Fixed | `npm audit`. |
| N-01 | Info | `Dockerfile` | `node:20-alpine` tidak dipin digest dan Node 20 mendekati EOL; upgrade major runtime tidak dilakukan. | **Not fixed**. | - |

## Perlu tindakan manual operator

1. Salin perubahan `nginx/kostku.conf` (atau Apache) ke server dan reload. Pastikan blok HTTPS 443 (Certbot) memuat direktif proxy yang sama (X-Real-IP & X-Forwarded-For ditimpa, `client_max_body_size 6m`) serta redirect 80â†’443.
2. Pastikan port app hanya `127.0.0.1:3002` di server: `ss -ltnp | grep 3002` harus menunjukkan `127.0.0.1`, bukan `0.0.0.0` (compose di repo sudah benar; kontainer lama dengan compose lama mungkin berbeda). Jika UFW/Docker membuka publish, tutup di firewall. Pembatas login memercayai `X-Real-IP`, jadi akses langsung ke port itu memungkinkan pemalsuan IP.
3. (Opsional) Cegah okupansi ganda secara atomik: `CREATE UNIQUE INDEX room_one_active_tenant ON "Tenant"("roomId") WHERE status='ACTIVE';` setelah memastikan data tidak ada duplikat.
4. Rotasi secret hanya bila pernah bocor; tidak ditemukan secret di repo. Pastikan `DB_PASSWORD` kuat dan `.env` server `chmod 600`.
5. Batasi akses SSH/GitHub secrets, aktifkan branch protection pada `main`, dan pertimbangkan deploy hanya dari `main` (G-02).
6. Backup DB sebelum deploy ini: `prisma db push` akan menambah 5 index (aditif).
7. Tambahkan pembersihan `X-Forwarded-*` serupa bila ada CDN/Cloudflare di depan Nginx (gunakan real_ip module).

## Verifikasi yang dijalankan

- `npm test` â†’ 5 pass, 0 fail (termasuk regresi `safeAssetUrl`/`whatsappDigits`).
- `npx tsc --noEmit` â†’ exit 0.
- `npm run lint` â†’ 0 error baru; 2 error (`react-hooks/set-state-in-effect` di `admin/aktivitas/page.tsx:72`, `components/ui/theme-provider.tsx:87`) dan 31 warning sudah ada sebelum perubahan (baseline dengan `git stash -u`: 33 problems, sama).
- `npx prisma validate` â†’ valid. `npm run build` dengan `DATABASE_URL` dummy â†’ sukses.
- Tidak dijalankan: `docker build`, uji Nginx/Apache, workflow GitHub (tidak tersedia di lingkungan ini).

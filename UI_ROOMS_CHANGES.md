# Perubahan UI/UX Admin Kamar

Branch kerja: `ui/rooms-improvements`  
Halaman: `/admin/kamar` — “Denah & Manajemen Kamar”

## Ringkasan perubahan A–J

| Butir | Perubahan dan file |
| --- | --- |
| A. Istilah status | `src/lib/room-ui.ts` menjadi sumber label UI: `AVAILABLE` → **Tersedia**, `OCCUPIED` → **Terisi**, `MAINTENANCE` → **Perbaikan**. Kartu ringkasan, badge foto, filter, tombol status, dan pilihan di formulir edit menggunakan istilah yang sama. Enum database dan nilai API tidak berubah. |
| B. Aksi kartu | `src/app/admin/kamar/page.tsx`: aksi hapus berada di menu ⋯. Dialog hapus menyebut nomor kamar. Mengubah status menjadi Terisi tanpa penghuni aktif meminta konfirmasi dan menyarankan alur tambah penghuni. Perubahan status menampilkan toast **Urungkan**; aksi kartu memakai `room.status`, sedangkan perubahan lewat formulir edit diurungkan lewat `room.update`, sama dengan panggilan yang menyimpan perubahan awal. `src/lib/kost-context.tsx` sekarang meneruskan kegagalan `updateRoomStatus` setelah melaporkannya agar UI tidak menampilkan sukses palsu. |
| C. Okupansi | `computeOccupancy` di `src/lib/room-ui.ts` menghitung kamar dengan penghuni `ACTIVE` secara unik. Ringkasan menampilkan jumlah dan persentase okupansi aktif, serta jumlah kamar yang berlabel status Terisi. Kartu Terisi tanpa penghuni aktif menampilkan peringatan. |
| D. Harga | `priceRoundingHint` memberi saran pembulatan ke Rp1.000 terdekat pada formulir tambah dan edit tanpa memblokir penyimpanan. Validasi harga server/API tidak diubah. |
| E. Foto | `RoomPhoto` di `src/app/admin/kamar/page.tsx` memakai rasio 4:3, `object-cover`, `next/image` tanpa optimasi server, dan URL yang lolos `safeAssetUrl`. URL kosong atau gambar gagal dimuat menampilkan placeholder “Foto belum tersedia”. |
| F. Keterbacaan | Label Penghuni, Fasilitas, dan lantai memakai teks minimal 12px; harga dibuat lebih menonjol dan `/ bulan` lebih redup. Badge status memakai warna dan ikon. Warna tema terang mengikuti override tema yang sudah ada di `src/app/globals.css`; file tema global tidak diubah. |
| G. Kamar tersedia | Kartu kamar Tersedia menampilkan satu baris “Siap huni” dan tautan ke halaman penghuni yang sudah ada (`/admin/penghuni`). |
| H. Tampilan | Toggle **Kartu / Denah**; Denah mengelompokkan kamar per lantai dan tiap kotak membuka formulir edit yang sama. Pengurutan mendukung nomor kamar, harga, dan status. Pilihan disimpan dalam state React selama halaman aktif; tidak ada data sensitif atau preferensi yang disimpan ke `localStorage`. Info jatuh tempo/telat hanya memakai invoice yang sudah tersedia di context, tanpa endpoint/query baru. |
| I. Navigasi | `src/app/admin/admin-shell.tsx`: badge menu Kamar berasal dari jumlah kamar berstatus Tersedia dan kini punya tooltip serta accessible name yang menjelaskan artinya. Pemeriksaan kode menemukan 8 item navigasi, bukan 9; desktop sudah memakai scroll horizontal dan layar kecil memakai menu hamburger dengan daftar yang dapat di-scroll. Label “June” tidak ditemukan di shell admin; tombol akun menampilkan nama pengguna, jadi tidak diubah menjadi label periode. |
| J. Aksesibilitas | Filter lantai/status dan toggle tampilan memakai grup tombol `aria-pressed`; tombol status per kartu, edit, menu aksi, dan log menyebut nomor kamar pada accessible name. Fokus keyboard terlihat. Tombol aksi utama dan kontrol kartu memakai target sentuh minimal sekitar 40px. Dialog hapus memakai `alertdialog` dan menyebut kamar yang dipilih. |

Test regresi untuk label status, okupansi dari penghuni aktif, saran pembulatan, pengurutan, pengelompokan lantai, dan helper invoice berada di `tests/room-ui.test.mjs` dengan kerangka `node --test` yang sudah dipakai repo.

## Batasan dan keputusan

- Tidak ada perubahan skema Prisma, API, nama field, endpoint, CSP, atau domain aset eksternal.
- `safeAssetUrl` tetap menjadi validasi sumber foto. Komponen gambar menggunakan `unoptimized` agar browser mengambil URL foto yang sudah lolos validasi secara langsung tanpa menambah konfigurasi host optimizer.
- Angka utama okupansi adalah jumlah kamar dengan penghuni aktif, bukan sekadar jumlah status kamar Terisi. Baris “Label status Terisi” mempertahankan visibilitas hitungan lama agar perbedaan data mudah dikenali.
- Invoice hanya ditampilkan jika respons/context yang telah ada menyediakan tagihan `UNPAID` atau `OVERDUE` untuk penghuni aktif. Tidak ada query atau endpoint baru.
- Risiko CSP: tidak ada directive CSP yang diubah. `img-src` yang ada mengizinkan sumber `self`, `data:`, `blob:`, dan `https:`; foto HTTPS yang lolos `safeAssetUrl` tetap bergantung pada directive tersebut. Pemeriksaan CSP di browser nyata belum dilakukan.

## Verifikasi

| Perintah | Hasil |
| --- | --- |
| `npx tsc --noEmit` | Lulus, exit 0, tanpa output. |
| `npm test` | Lulus, 11 test; 0 gagal. Termasuk seluruh test helper kamar dan test yang sudah ada. |
| `npm run lint` | Exit 1 dengan **2 error** di `src/app/admin/aktivitas/page.tsx:72` dan `src/components/ui/theme-provider.tsx:87`; keduanya di luar file perubahan dan sesuai baseline yang diberikan (2 error). Tidak ada error lint di file yang diubah. Ada 24 warning, lebih sedikit dari baseline sekitar 31. |
| `npm run build -- --webpack` dengan `DATABASE_URL` dummy | Lulus, exit 0. Next.js mengompilasi, memeriksa TypeScript, dan menyelesaikan tahap static generation 16/16; route table tetap menandai halaman admin sebagai dinamis. Webpack di sandbox mendapat `EPERM` saat menulis `.next`; pengulangan di luar sandbox berhasil. |
| `npm run build` dengan `DATABASE_URL` dummy | Gagal, exit 1. Turbopack gagal dua kali (di dalam dan di luar sandbox) saat membuat proses anak PostCSS untuk `src/app/globals.css` (`node process exited before we could connect to it with exit code: 0`). Perintah Webpack di atas berhasil mengompilasi kode dan menyelesaikan build. `DATABASE_URL` dipasang dari shell dengan nilai dummy dan tidak ada migrasi. Banner standar Next.js menyebut `.env`; isinya tidak dibuka atau dicetak. |
| Runtime/visual admin, kedua tema, browser console dan CSP | **TIDAK DILAKUKAN.** Halaman admin bersifat dinamis dan memerlukan sesi login serta data. Tidak tersedia sesi admin/database uji yang sah dalam verifikasi ini; build hanya membuktikan kompilasi dan prerender, bukan render halaman Kamar setelah login. |

## Uji manual yang perlu dilakukan di browser

1. Login ke admin, buka **Kamar & Denah**, lalu periksa ringkasan, filter lantai 1–4/status, dan konsistensi label Tersedia/Terisi/Perbaikan.
2. Di tema gelap dan terang, periksa kontras teks, badge warna+ikon, placeholder foto, harga, dan saran pembulatan pada tambah/edit.
3. Ubah status kamar melalui kartu dan formulir edit; cek konfirmasi kamar tanpa penghuni aktif, toast **Urungkan**, dan hasil status setelah diurungkan.
4. Buka menu ⋯ pada beberapa kartu, cek dialog hapus menyebut nomor kamar, dan pastikan kamar Terisi tetap mengikuti aturan lama.
5. Coba tampilan Denah, urutan nomor/harga/status, klik kotak kamar untuk edit, serta cek data jatuh tempo saat invoice tersedia/tidak tersedia.
6. Uji keyboard (Tab, Enter, Space, fokus terlihat) dan layar mobile sempit: ukuran target tombol, menu hamburger, serta scroll daftar navigasi.
7. Periksa browser console dan tab Network untuk error render, gambar, serta pelanggaran Content Security Policy pada kedua tema.

## Kelompok commit

- `feat: add room UI helpers (status labels, occupancy, price hint, sort) with tests`
- `feat: add due invoice room hint helper`
- `feat: improve admin room management UX`
- `docs: document room UI improvements`

Perubahan tetap di branch terpisah dan tidak di-push atau di-deploy.

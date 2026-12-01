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
| Runtime/visual admin dan interaksi | Lulus pada server development lokal dengan PostgreSQL uji terisolasi, skema disiapkan pada database sementara, empat kamar DEMO, dan akun admin sementara. Halaman `/admin/kamar` menampilkan data setelah fetch. Tema gelap dan terang terbaca; Denah mengelompokkan kamar per lantai; urutan harga benar; input Rp1.500.001 menampilkan saran Rp1.500.000. Konfirmasi status tanpa penghuni tampil, lalu aksi **Urungkan** mengembalikan DEMO-103 ke Tersedia. Dialog hapus menyebut DEMO-103 dan berhasil dibatalkan tanpa menghapus kamar. Console browser tidak menunjukkan error/warning. |
| Runtime mobile dan CSP | Pada viewport override 390×844, lebar CSS efektif browser 468px; menu hamburger menampilkan delapan tautan navigasi dan seluruh kontrol kamar tetap bisa diakses. Tidak terlihat overflow horizontal bermakna; pengukuran DOM menunjukkan selisih 1px pada lebar body (pembulatan). Tidak ada pelanggaran CSP di console lokal. Header CSP produksi dan permintaan gambar eksternal tidak diuji terhadap domain live. |

## Uji lanjutan pada lingkungan produksi

Runtime lokal di atas memakai data DEMO dan bukan database produksi. Lakukan pemeriksaan berikut pada deployment setelah perubahan dirilis:

1. Periksa filter lantai/status, tombol edit, log perbaikan, dan tautan tambah penghuni dengan data operasional.
2. Periksa foto yang berasal dari URL produksi yang lolos `safeAssetUrl`, termasuk respons gambar gagal, di tab Network.
3. Periksa console dan Network untuk header/pelanggaran Content Security Policy pada kedua tema; CSP produksi/domain gambar tidak dapat disimpulkan dari server development lokal.
4. Uji keyboard dan perangkat mobile fisik, termasuk ukuran target sentuh dan menu hamburger.
5. Pantau waktu tampil data awal pada login nyata secara terpisah. Pengujian ini tidak mengukur atau mendiagnosis kelambatan database produksi.

Container PostgreSQL sementara dihentikan setelah verifikasi; proses server lokal juga dihentikan. Tidak ada perubahan atau migrasi ke database produksi, push, maupun deploy.

## Kelompok commit

- `feat: add room UI helpers (status labels, occupancy, price hint, sort) with tests`
- `feat: add due invoice room hint helper`
- `feat: improve admin room management UX`
- `docs: document room UI improvements`

Perubahan tetap di branch terpisah dan tidak di-push atau di-deploy.

# Dashboard Pilot AI Sales Workflow

Dashboard demo untuk proyek portofolio "AI sales workflow" (PT Laut Timur Pangan, **fiktif**).
Semua data adalah **data demo buatan**, bukan hasil pilot nyata.

**Live demo:** https://pilot-ai-sales-dashboard.vercel.app

## Menjalankan di komputer

Tidak perlu install apa pun. Buka `index.html` di browser (klik dua kali).
Grafik memakai Chart.js dari CDN, jadi butuh internet.

Kalau ingin lewat server lokal (lebih mirip Vercel):

```bash
npx serve .
```

## Struktur

| File | Isi |
|---|---|
| `index.html` | Kerangka halaman: sidebar, filter, tombol |
| `css/style.css` | Semua tampilan (warna di bagian `:root`) |
| `data/demo-data.js` | **Data demo**: sales, produk & harga, log harian, lead, follow-up, insiden, target. Boleh diedit langsung. |
| `tools/generate-demo.js` | Membuat ulang `data/demo-data.js`: `node tools/generate-demo.js` (ubah `CONFIG` di atas file) |
| `js/store.js` | Penyimpanan (localStorage) + rumus metrik & target |
| `js/ui.js` | Komponen kecil: modal, form, drawer, tabel, grafik |
| `js/pages.js` | Isi tiap halaman + form input + template pesan |
| `js/app.js` | Navigasi, filter global, Mode Demo (Admin/Sales) |

## Cara data bekerja

- Saat pertama dibuka, data diambil dari `data/demo-data.js`.
- Setiap input/edit disimpan di **localStorage browser** (tidak ke server).
- Setelah mengedit `demo-data.js`, klik **Mode Demo → Reset ke data demo** supaya perubahan terlihat.
- Backup / pindah komputer: **Pengaturan → Export JSON / Import JSON**.

## Mode Demo

- **Admin**: lihat semua sales, ubah target, harga, tim, export/import/reset data.
- **Sales**: hanya melihat & mengisi data sendiri.

Ini simulasi peran, **bukan login sungguhan**. Siapa pun bisa berganti peran.

## Deploy ke Vercel

Situs statis, tanpa build:

1. Push folder ini ke GitHub, lalu di Vercel pilih **Add New → Project → Import**. Framework: **Other**, build command kosong, output directory `.`.
2. Atau lewat CLI: `npm i -g vercel` lalu `vercel` di folder ini.

`.vercelignore` membuat folder `tools/` tidak ikut di-deploy.

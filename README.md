# RIZ-Q Nota Balik

Aplikasi web untuk membuat, mengelola, dan mengekspor **Nota Balik** (JPG) untuk RIZ-Q Semangka.
Berdiri sendiri, dan dirancang agar nanti mudah digabungkan ke project dashboard `pembukuan-semangka`
(stack-nya sama: React + Vite + Tailwind v4, Express, PostgreSQL).

## Struktur

```
nota-balik/
├── backend/                  Express API (CommonJS, sama seperti dashboard)
│   ├── migrations/           SQL non-destruktif + run.js (tabel tracking: nota_balik_migrations)
│   ├── scripts/              db-local.mjs (PostgreSQL lokal), setup-env.js, seed-admin.js
│   ├── src/
│   │   ├── config/db.js
│   │   ├── controllers/      authController, notaBalikController
│   │   ├── middleware/auth.js  (JWT)
│   │   ├── routes/index.js
│   │   └── utils/notaCalc.js   ← logika hitung & validasi (salinan identik di frontend)
│   └── tests/                node:test (unit + API terhadap database test)
├── frontend/                 React SPA
│   └── src/
│       ├── components/NotaTemplate.jsx + nota.css  ← template nota (preview, detail, export)
│       ├── components/ScaledNota.jsx, NumberField.jsx, ui.jsx
│       ├── hooks/useNotaExporter.jsx               ← export JPG dari elemen template
│       ├── pages/Login, Home, NotaForm, NotaDetail
│       └── utils/notaCalc.js, format.js, exportJpg.js
├── Nota Jual 2026.xlsx       referensi layout
└── logo rizqs.jpg            logo resmi
```

## Menjalankan secara lokal (Windows)

Butuh Node.js 20+. Tidak perlu install PostgreSQL/Docker — PostgreSQL 17 dijalankan dari paket npm `embedded-postgres`.

```bash
# 1) Backend — sekali saja
cd backend
npm install
npm run setup            # membuat backend/.env (password DB & JWT secret acak)
npm run db               # start PostgreSQL lokal di 127.0.0.1:5434 (jalan di background)
npm run migrate          # membuat tabel
npm run seed:admin -- admin <password> "Admin RIZ-Q"   # akun login lokal

# 2) Backend — setiap kali bekerja
npm run db               # jika PostgreSQL belum jalan (cek: npm run db -- status)
npm run dev              # API di http://localhost:5050

# 3) Frontend (terminal lain)
cd frontend
npm install
npm run dev              # http://localhost:5174
```

Hentikan PostgreSQL lokal: `npm run db -- stop` (di folder backend).

**Buka dari HP:** sambungkan HP ke Wi-Fi yang sama, lalu buka `http://<IP-komputer>:5174`
(alamat "Network" yang tampil saat `npm run dev` di frontend). Jika tidak bisa, izinkan Node.js di Windows Firewall.

## Migration

```bash
cd backend
npm run migrate          # database di DATABASE_URL
npm run migrate:test     # database test di TEST_DATABASE_URL
```

- Hanya `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`. `run.js` menolak file yang berisi DROP/TRUNCATE/DELETE.
- `001_users_if_not_exists.sql` identik dengan tabel `users` dashboard → di Supabase otomatis dilewati.
- `005_periode_pembukuan_if_not_exists.sql` identik dengan tabel `periode_pembukuan` (buka/tutup buku) di
  pembukuan-semangka → saat digabung, Nota Balik memakai buku yang sama.
- Tracking memakai tabel `nota_balik_migrations` (tidak menyentuh `_migrations` milik dashboard).
- **Migration tidak dijalankan otomatis oleh GitHub Actions.** Jalankan migration ke Supabase lebih dulu
  sebelum push fitur yang butuh tabel baru (lihat "Migration & akun di Supabase" di bawah).

## Deploy (production)

Nota Balik dideploy **terpisah** dari dashboard: repo GitHub, project Vercel, site Netlify, dan project
Supabase sendiri (akun login juga terpisah).

| Komponen | Layanan | Catatan |
|---|---|---|
| Frontend | Netlify — `rizqs-nota-balik.netlify.app` | `frontend/public/_redirects` (SPA), `_headers` (noindex) |
| Backend | Vercel — region `sin1` (Singapura) | `backend/vercel.json`, entry `backend/api/index.js` |
| Database | Supabase (gratis) | Pakai **Transaction pooler** (port 6543) untuk `DATABASE_URL` |

**Otomatis (GitHub Actions)** — `.github/workflows/`:
- `deploy.yml`: PR ke `main` → test saja. Push/merge ke `main` → test → deploy Vercel + Netlify.
- `keep-alive.yml`: Senin & Kamis 09.00 WIB memanggil `/api/health/db` agar Supabase gratis tidak di-pause.

**GitHub Secrets yang dibutuhkan:**

| Secret | Isi |
|---|---|
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | akses deploy Vercel |
| `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID` | akses deploy Netlify |
| `VITE_API_URL` | URL backend + `/api`, mis. `https://<project>.vercel.app/api` |

**Environment variables di Vercel:** `DATABASE_URL` (Supabase pooler), `JWT_SECRET` (acak, panjang),
`FRONTEND_URL=https://rizqs-nota-balik.netlify.app`.

**Migration & akun di Supabase** (dari komputer lokal, `DATABASE_URL` sementara diarahkan ke Supabase):
```bash
cd backend
npm run migrate
npm run seed:admin -- admin <password> "Admin RIZ-Q" --force
```

**Keamanan login:** maksimal 10 percobaan gagal per IP dalam 15 menit (tabel `nota_balik_login_attempts`).

## Testing

```bash
cd backend
npm test                 # unit kalkulasi + API (pakai database nota_balik_test, bukan database utama)
```

## API

Semua endpoint (kecuali login) butuh header `Authorization: Bearer <token>`.

| Method | Endpoint | Keterangan |
|---|---|---|
| POST | `/api/auth/login` | `{ username, password }` |
| GET | `/api/auth/me` | user aktif |
| GET | `/api/nota-balik?q=&pengirim=&from=&to=&page=&limit=` | daftar nota (`pengirim` = nama sama persis, abaikan huruf besar/kecil & spasi tepi) |
| GET | `/api/nota-balik/pengirim` | daftar nama pengirim unik + jumlah nota (untuk filter) |
| GET | `/api/nota-balik/:id` | detail + barang |
| POST | `/api/nota-balik` | buat (total dihitung ulang server) |
| PUT | `/api/nota-balik/:id` | ubah (header + seluruh barang, 1 transaction) |
| DELETE | `/api/nota-balik/:id` | hapus (barang ikut terhapus via CASCADE) |

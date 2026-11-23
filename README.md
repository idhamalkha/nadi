# Nadi — Sistem Informasi Rumah Sakit (Perawat & Dokter)

Aplikasi internal rumah sakit untuk peran **Perawat** dan **Dokter**, beroperasi berdampingan dengan aplikasi **NutriCare** menggunakan basis data bersama (Supabase PostgreSQL: "2 aplikasi 1 db").

---

## Arsitektur 2 Aplikasi 1 Database

| Aspek | NutriCare | Nadi |
|---|---|---|
| **Fokus Layanan** | Manajemen gizi, dapur, logistik bahan makanan, distribusi makanan | Rekam medis, antrean poli, pendaftaran pasien RS, kamar rawat inap, diagnosis dokter |
| **Pengguna** | `ahli-gizi`, `waiter`, `logistik`, `dapur` | `perawat`, `dokter` |
| **Format No. RM** | `NC-xxxx` | `RS-YYYY-NNNNNN` |
| **Tabel Milik Sendiri** | `resep_makanan`, `menu_paket`, `permintaan_perawat`, `logistik_*`, dll. | `pasien_rs`, `kunjungan`, `diagnosis`, `rekam_medis`, `kamar`, `tempat_tidur`, `riwayat_kamar`, `tanda_vital`, `jadwal_dokter`, `revisi_diagnosis` |
| **Tabel Bersama** | `profiles` (ditambah role `'dokter'`), `notifications`, `audit_log`, `pasien` (NutriCare) | `profiles`, `notifications`, `audit_log`, `pasien` (serah terima otomatis saat rawat inap) |

---

## Titik Integrasi Nadi &rarr; NutriCare

1. **Serah Terima Pasien Rawat Inap (`/api/kamar/tetapkan`)**:
   - Ketika perawat menetapkan kamar pada pasien dengan indikasi rawat inap (`Menunggu Kamar`), Nadi otomatis:
     - Menghitung kebutuhan kalori basal (BMR) & total energi harian dengan rumus **Mifflin-St Jeor** dikalikan faktor aktivitas (`1.2` bed rest / `1.3` mobilisasi).
     - Menulis/memulihkan data pasien ke tabel `pasien` NutriCare (`status: 'Aktif'`, sinkronisasi alergi/pantangan).
     - Menembak notifikasi ke peran `'ahli-gizi'` di NutriCare via tabel `notifications`.
2. **Laporan Kondisi Pasien (`/api/laporan-kondisi`)**:
   - Perawat Nadi dapat melaporkan keluhan makan, sisa makanan, atau kondisi klinis pasien rawat inap.
   - Nadi menyimpannya di `laporan_kondisi_pasien` dan menyinkronkannya ke `permintaan_perawat` di NutriCare agar langsung ditindaklanjuti tim gizi.

---

## Struktur Folder Nadi

```
nadi/
├── api/
│   └── index.ts                 # Handler serverless Vercel
├── public/                      # Frontend UI (Vanilla JS & Modern CSS)
│   ├── index.html               # Halaman login username/password
│   ├── css/
│   │   └── style.css            # Desain antarmuka responsif & format cetak A4
│   ├── js/
│   │   ├── api.js               # Klien API terintegrasi
│   │   ├── perawat.js           # Logika Dashboard Perawat
│   │   └── dokter.js            # Logika Dashboard Dokter & Resume Medis
│   └── pages/
│       ├── perawat.html         # Portal Perawat
│       └── dokter.html          # Portal Dokter
├── server/                      # Backend API (Fastify + TypeScript + pg)
│   ├── src/
│   │   ├── app.ts               # Inisialisasi Fastify
│   │   ├── config.ts            # Konfigurasi & Variabel Lingkungan
│   │   ├── rbac.ts              # Matrix Izin (Perawat vs Dokter)
│   │   ├── auth/                # Middleware autentikasi
│   │   ├── db/                  # Pool koneksi pg, migrasi, dan seeder
│   │   ├── http/                # Serializer & Error Handling
│   │   ├── modules/             # Logika Bisnis (Kunjungan, Kamar, Rekam Medis, Diagnosis, dll.)
│   │   ├── routes/              # Endpoint REST API
│   │   └── rules/               # Aturan klinis (Mifflin-St Jeor, usia)
│   └── tests/                   # Test Suite (Vitest)
│       ├── core/                # Test app & healthcheck
│       ├── rules/               # Test rumus kalori & RBAC
│       ├── modules/             # Test aturan diagnosis & finalisasi
│       └── integration/         # E2E test lengkap 11 langkah aliran kerja
├── supabase/
│   ├── migrations/              # SQL Migrasi DB Supabase
│   └── seed.sql                 # Data awal kamar & bed
└── vercel.json                  # Konfigurasi deploy Vercel
```

---

## Cara Menjalankan

### 1. Menjalankan Server Lokal
```bash
cd server
npm install
npm run dev
```
Akses di browser: `http://localhost:3018`

### Akun demo

Akun dokter demo yang dibuat oleh `server/src/db/seed-dokter.ts`:

| Peran | Username | Password |
|---|---|---|
| Dokter | `dokter` | `dokter123` |

Akun ini hanya untuk pengembangan/demo. Ganti password sebelum penggunaan nyata dan jangan gunakan kredensial ini di production. Seeder ini tidak membuat akun perawat; login perawat memerlukan akun Supabase Auth aktif dengan profil berperan `perawat`.

### 2. Menjalankan Unit & Integration Tests
```bash
cd server
npm run test:run
```
Seluruh 38 skenario pengujian akan dijalankan (aturan klinis, izin RBAC, hingga alur kerja lengkap dari pendaftaran hingga serah terima ke NutriCare).

### 3. Migrasi Database (Bila Dibutuhkan)
```bash
cd server
npm run migrate
```

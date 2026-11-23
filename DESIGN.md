# Nadi — Design Direction & Visual Identity

## 1. Identitas & Tujuan Produk
- **Produk**: Nadi — Sistem Informasi Pelayanan Klinis Rumah Sakit (EHR).
- **Pengguna**: Perawat (Registrasi, Triase & Tanda Vital, Alokasi Bed, Evaluasi Gizi) dan Dokter (Poli, Pemeriksaan Fisik, SOAP, Diagnosis ICD-10, Resume Medis).
- **Nuansa & Karakter**: Tenang, presisi, klinis, fokus, dan bebas distraksi. Informasi medis krusial (tanda vital, alergi, status antrean) terbaca seketika tanpa dekorasi yang membingungkan.

## 2. Pembeda Visual dari NutriCare (2 Aplikasi, 1 DB)
- **NutriCare**: Dominan warna hijau tua hutan (`#1b4332`), emerald (`#2d6a4f`), mint, ikon sendok-garpu/dapur/gizi.
- **Nadi**: Dominan warna **Deep Clinical Navy** (`#0c192c`), **Slate Gray** (`#0f172a`), dengan aksen **Medical Cyan/Sky Blue** (`#0284c7`), **Vital Crimson** (`#e11d48`) untuk peringatan klinis/alergi, dan logo gelombang ritme detak jantung (EKG/Nadi).

## 3. Sistem Tipografi & Angka
- **Antarmuka Utama**: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Plus Jakarta Sans", sans-serif`.
- **Angka Medis & Kode**: Monospace berjarak tetap (`ui-monospace, "SF Mono", Consolas, monospace`) untuk No. RM (`RS-2026-000001`), kode ICD-10/ICD-9, hasil laboratorium, dan tanda vital (TD: 120/80 mmHg, Suhu: 36.8 °C, Nadi: 82x/mnt).

## 4. Palet Warna (Sesuai Anti-Slop & Standar Aksesibilitas WCAG AAA/AA)
- **Sidebar Background**: `#0c192c` (Deep Navy)
- **Sidebar Text**: `#94a3b8` (Slate Muted), `#ffffff` (Active/White)
- **Sidebar Active Nav**: Background `#1e293b`, border kiri `#0284c7` (3px)
- **Page Background**: `#f8fafc` (Ultra Light Slate)
- **Card Surface**: `#ffffff` dengan border halus `1px solid #e2e8f0`
- **Text Primary**: `#0f172a` (Kontras 18.2:1 terhadap putih)
- **Text Secondary**: `#475569` (Kontras 5.5:1 terhadap putih)
- **Aksen Primer (Klinis)**: `#0284c7`
- **Status Badges**:
  - `Terdaftar`: Background `#f1f5f9`, Text `#334155`, Border `#cbd5e1`
  - `Dalam Pemeriksaan`: Background `#e0f2fe`, Text `#0369a1`, Border `#bae6fd`
  - `Menunggu Kamar`: Background `#fef3c7`, Text `#92400e`, Border `#fde68a`
  - `Dirawat`: Background `#ede9fe`, Text `#5b21b6`, Border `#ddd6fe`
  - `Selesai` / `Pulang`: Background `#dcfce7`, Text `#15803d`, Border `#bbf7d0`
  - `Dibatalkan`: Background `#fee2e2`, Text `#991b1b`, Border `#fecaca`

## 5. Tata Letak (Sidebar & Topbar)
- **Sidebar**: Logo Rumah Sakit dengan ritme EKG, jam & tanggal real-time, judul modul navigasi dengan SVG icon, badge hitungan status (mis. jumlah pasien menunggu), profile card perawat/dokter dan tombol ganti peran di bagian bawah.
- **Topbar**: Breadcrumb rute aktif, indikator ruangan/shift aktif, panel notifikasi terintegrasi dengan polling otomatis 30 detik, tombol aksi cepat.
- **Layout Konten**:
  - Dashboard KPI jujur (Menunggu Triase, Dalam Poli, Menunggu Kamar, Selesai Hari Ini).
  - Form modular terpisah rapi dengan grid responsif (desktop, tablet, mobile).
  - Mode Cetak Lembar Resume Medis A4 resmi dengan kop instansi dan area tanda tangan dokter.

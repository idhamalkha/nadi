-- Migrasi 01: Tambah peran dokter ke tabel bersama (kompatibel mundur)
-- Jalankan dari repo Nadi; NutriCare tidak perlu migrasi ini.

-- Perluas CHECK role di profiles (drop + re-add, pola dari 20261114000009_role_dapur.sql NutriCare)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('logistik','ahli-gizi','perawat','waiter','dapur','dokter'));

-- Perluas CHECK role di notifications
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_role_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_role_check
  CHECK (role IN ('logistik','ahli-gizi','perawat','waiter','dapur','dokter'));

-- Perluas CHECK aksi di audit_log (tambah cetak, finalisasi, revisi)
ALTER TABLE public.audit_log DROP CONSTRAINT IF EXISTS audit_log_aksi_check;
ALTER TABLE public.audit_log ADD CONSTRAINT audit_log_aksi_check
  CHECK (aksi IN ('create','update','delete','restore','login','reset','cetak','finalisasi','revisi'));

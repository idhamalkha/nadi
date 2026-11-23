-- Migrasi 03: Data fisik dan keluhan awal dipindah ke data pasien
-- Form Kunjungan Baru hanya memuat pasien, dokter, tanggal, dan slot waktu.
-- Nilai di tabel kunjungan tetap ada: server menyalinnya dari pasien saat kunjungan dibuat.
-- Kolom dibuat nullable agar pasien lama tidak ditolak; pasien baru diwajibkan lewat server.

ALTER TABLE pasien_rs
  ADD COLUMN IF NOT EXISTS bb numeric(6,2),
  ADD COLUMN IF NOT EXISTS tb numeric(6,2),
  ADD COLUMN IF NOT EXISTS faktor_aktivitas numeric(5,3)
    CHECK (faktor_aktivitas IN (1.2,1.375,1.55,1.725,1.9)),
  ADD COLUMN IF NOT EXISTS keluhan_awal text NOT NULL DEFAULT '';

-- Isi pasien lama dari kunjungan terbarunya
UPDATE pasien_rs p
SET bb = k.bb,
    tb = k.tb,
    faktor_aktivitas = k.faktor_aktivitas,
    keluhan_awal = k.keluhan_awal
FROM (
  SELECT DISTINCT ON (pasien_rs_id) pasien_rs_id, bb, tb, faktor_aktivitas, keluhan_awal
  FROM kunjungan
  WHERE deleted_at IS NULL
  ORDER BY pasien_rs_id, tanggal DESC, created_at DESC
) k
WHERE k.pasien_rs_id = p.id AND p.bb IS NULL;

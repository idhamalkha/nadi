-- Seed data demo untuk Nadi (jalankan setelah migrasi)
-- Asumsi: profiles sudah ada dokter dan perawat dari seed NutriCare

-- Ruangan contoh
INSERT INTO ruangan (kode, nama, kelas) VALUES
  ('R-VIP', 'Ruang VIP', 'VIP'),
  ('R-A1', 'Ruang Anggrek 1', 'I'),
  ('R-B1', 'Ruang Bougainvillea 1', 'II'),
  ('R-C1', 'Ruang Cempaka 1', 'III')
ON CONFLICT DO NOTHING;

-- Tempat tidur contoh (3 per ruangan)
DO $$
DECLARE
  r RECORD;
  i INT;
BEGIN
  FOR r IN SELECT id, kode FROM ruangan WHERE deleted_at IS NULL LOOP
    FOR i IN 1..3 LOOP
      INSERT INTO tempat_tidur (ruangan_id, nomor)
      VALUES (r.id, r.kode || '-' || i::text)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

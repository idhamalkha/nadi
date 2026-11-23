-- Migrasi 02: Tabel-tabel aplikasi Nadi
-- Prinsip: soft delete, CHECK untuk enum, indeks unik parsial, RLS aktif tanpa policy

-- ========== FUNGSI set_updated_at sudah ada (dari NutriCare) ==========

-- ========== DATA PASIEN PENDAFTARAN ==========
CREATE TABLE pasien_rs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rm            text NOT NULL,
  nama          text NOT NULL,
  jenis_kelamin text NOT NULL CHECK (jenis_kelamin IN ('L','P')),
  tanggal_lahir date NOT NULL,
  alamat        text NOT NULL DEFAULT '',
  telepon       text NOT NULL DEFAULT '',
  created_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  deleted_by    uuid REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX pasien_rs_rm_uq ON pasien_rs (lower(rm)) WHERE deleted_at IS NULL;
CREATE INDEX pasien_rs_nama_idx ON pasien_rs (lower(nama)) WHERE deleted_at IS NULL;
CREATE TRIGGER pasien_rs_updated_at BEFORE UPDATE ON pasien_rs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ========== PROFIL DOKTER (opsional, tambahan dari profiles) ==========
CREATE TABLE profil_dokter (
  user_id      uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  spesialisasi text NOT NULL DEFAULT '',
  aktif        boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER profil_dokter_updated_at BEFORE UPDATE ON profil_dokter FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ========== JADWAL PRAKTIK DOKTER ==========
CREATE TABLE jadwal_dokter (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dokter_id         uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  hari              smallint NOT NULL CHECK (hari BETWEEN 1 AND 7),
  jam_mulai         time NOT NULL,
  jam_selesai       time NOT NULL,
  durasi_slot_menit smallint NOT NULL DEFAULT 30 CHECK (durasi_slot_menit BETWEEN 10 AND 120),
  aktif             boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz,
  deleted_by        uuid REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT jadwal_dokter_jam_check CHECK (jam_selesai > jam_mulai)
);
CREATE UNIQUE INDEX jadwal_dokter_uq ON jadwal_dokter (dokter_id, hari, jam_mulai) WHERE deleted_at IS NULL AND aktif = true;
CREATE TRIGGER jadwal_dokter_updated_at BEFORE UPDATE ON jadwal_dokter FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ========== KUNJUNGAN / BOOKING ==========
CREATE TABLE kunjungan (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pasien_rs_id     uuid NOT NULL REFERENCES pasien_rs(id) ON DELETE RESTRICT,
  dokter_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  tanggal          date NOT NULL,
  slot_mulai       time NOT NULL,
  bb               numeric(6,2) NOT NULL,
  tb               numeric(6,2) NOT NULL,
  faktor_aktivitas numeric(5,3) NOT NULL CHECK (faktor_aktivitas IN (1.2,1.375,1.55,1.725,1.9)),
  keluhan_awal     text NOT NULL DEFAULT '',
  jenis_rawat      text NOT NULL DEFAULT 'Jalan' CHECK (jenis_rawat IN ('Jalan','Inap')),
  status           text NOT NULL DEFAULT 'Terdaftar'
                   CHECK (status IN ('Terdaftar','Dalam Pemeriksaan','Selesai Diagnosis',
                                     'Menunggu Kamar','Dirawat','Pulang','Selesai','Dibatalkan')),
  nomor_antrean    integer NOT NULL DEFAULT 1,
  selesai_at       timestamptz,
  created_by       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES profiles(id) ON DELETE SET NULL
);
-- Satu slot tidak boleh dipesan dua kali (database mencegah race condition)
CREATE UNIQUE INDEX kunjungan_slot_uq ON kunjungan (dokter_id, tanggal, slot_mulai)
  WHERE deleted_at IS NULL AND status <> 'Dibatalkan';
CREATE INDEX kunjungan_tanggal_idx ON kunjungan (tanggal) WHERE deleted_at IS NULL;
CREATE TRIGGER kunjungan_updated_at BEFORE UPDATE ON kunjungan FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ========== DIAGNOSIS PASIEN ==========
CREATE TABLE diagnosis_pasien (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kunjungan_id      uuid NOT NULL UNIQUE REFERENCES kunjungan(id) ON DELETE RESTRICT,
  diagnosis_utama   text,
  kode_icd10        text,
  status_alergi     text DEFAULT 'Belum diketahui'
                    CHECK (status_alergi IN ('Ada','Tidak ada','Belum diketahui')),
  alergi            text,
  status_pantangan  text DEFAULT 'Tidak ada'
                    CHECK (status_pantangan IN ('Ada','Tidak ada')),
  pantangan         text,
  tekstur           text CHECK (tekstur IN ('Biasa','Lunak','Bubur','Cair')),
  kalori_manual     integer CHECK (kalori_manual BETWEEN 500 AND 5000),
  status            text NOT NULL DEFAULT 'Draf' CHECK (status IN ('Draf','Final')),
  final_at          timestamptz,
  final_oleh        uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER diagnosis_updated_at BEFORE UPDATE ON diagnosis_pasien FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ========== REKAM MEDIS ==========
CREATE TABLE rekam_medis (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kunjungan_id         uuid NOT NULL UNIQUE REFERENCES kunjungan(id) ON DELETE RESTRICT,
  keluhan_utama        text,
  riwayat_penyakit     text,
  pemeriksaan_fisik    text,
  tanda_vital          jsonb,
  pemeriksaan_penunjang text,
  pengobatan           text,
  rencana_tindak_lanjut text,
  indikasi_rawat_inap  text,
  status               text NOT NULL DEFAULT 'Draf' CHECK (status IN ('Draf','Final')),
  final_at             timestamptz,
  final_oleh           uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER rekam_medis_updated_at BEFORE UPDATE ON rekam_medis FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ========== REVISI KLINIS ==========
CREATE TABLE revisi_klinis (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entitas      text NOT NULL CHECK (entitas IN ('diagnosis','rekam_medis')),
  entitas_id   uuid NOT NULL,
  nomor_revisi integer NOT NULL DEFAULT 1,
  snapshot     jsonb NOT NULL,
  alasan       text NOT NULL DEFAULT '',
  dibuat_oleh  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ========== RUANGAN DAN TEMPAT TIDUR ==========
CREATE TABLE ruangan (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kode       text NOT NULL,
  nama       text NOT NULL,
  kelas      text,
  aktif      boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX ruangan_kode_uq ON ruangan (lower(kode)) WHERE deleted_at IS NULL;
CREATE TRIGGER ruangan_updated_at BEFORE UPDATE ON ruangan FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE tempat_tidur (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ruangan_id uuid NOT NULL REFERENCES ruangan(id) ON DELETE RESTRICT,
  nomor      text NOT NULL,
  aktif      boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX tempat_tidur_nomor_uq ON tempat_tidur (ruangan_id, lower(nomor)) WHERE deleted_at IS NULL;
CREATE TRIGGER tempat_tidur_updated_at BEFORE UPDATE ON tempat_tidur FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE penempatan_kamar (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kunjungan_id     uuid NOT NULL REFERENCES kunjungan(id) ON DELETE RESTRICT,
  tempat_tidur_id  uuid NOT NULL REFERENCES tempat_tidur(id) ON DELETE RESTRICT,
  mulai            timestamptz NOT NULL DEFAULT now(),
  selesai          timestamptz,
  ditempatkan_oleh uuid REFERENCES profiles(id) ON DELETE SET NULL
);
-- Satu tempat tidur hanya satu pasien aktif; satu pasien hanya satu tempat tidur aktif
CREATE UNIQUE INDEX penempatan_bed_aktif_uq     ON penempatan_kamar (tempat_tidur_id) WHERE selesai IS NULL;
CREATE UNIQUE INDEX penempatan_pasien_aktif_uq  ON penempatan_kamar (kunjungan_id)    WHERE selesai IS NULL;

-- ========== LAPORAN KONDISI PERAWAT (Nadi) ==========
-- Tabel terpisah dari laporan_kondisi NutriCare; disinkronkan saat dibuat.
CREATE TABLE laporan_kondisi_nadi (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kunjungan_id uuid NOT NULL REFERENCES kunjungan(id) ON DELETE RESTRICT,
  info         text NOT NULL,
  tanggal      date NOT NULL,
  waktu        time NOT NULL,
  status       text NOT NULL DEFAULT 'Baru' CHECK (status IN ('Baru','Evaluasi','Ditinjau')),
  created_by   uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz,
  deleted_by   uuid REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE INDEX laporan_nadi_kunjungan_idx ON laporan_kondisi_nadi (kunjungan_id) WHERE deleted_at IS NULL;
CREATE TRIGGER laporan_nadi_updated_at BEFORE UPDATE ON laporan_kondisi_nadi FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ========== ROW LEVEL SECURITY ==========
ALTER TABLE pasien_rs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE profil_dokter       ENABLE ROW LEVEL SECURITY;
ALTER TABLE jadwal_dokter       ENABLE ROW LEVEL SECURITY;
ALTER TABLE kunjungan           ENABLE ROW LEVEL SECURITY;
ALTER TABLE diagnosis_pasien    ENABLE ROW LEVEL SECURITY;
ALTER TABLE rekam_medis         ENABLE ROW LEVEL SECURITY;
ALTER TABLE revisi_klinis       ENABLE ROW LEVEL SECURITY;
ALTER TABLE ruangan             ENABLE ROW LEVEL SECURITY;
ALTER TABLE tempat_tidur        ENABLE ROW LEVEL SECURITY;
ALTER TABLE penempatan_kamar    ENABLE ROW LEVEL SECURITY;
ALTER TABLE laporan_kondisi_nadi ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE pasien_rs, profil_dokter, jadwal_dokter, kunjungan, diagnosis_pasien,
  rekam_medis, revisi_klinis, ruangan, tempat_tidur, penempatan_kamar, laporan_kondisi_nadi
  FROM anon, authenticated;

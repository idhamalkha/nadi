import { serializeId, serializeNumber, serializeDate, serializeTime } from './base.js';

export function serializePasienRs(row: any) {
  return {
    id: serializeId(row.id),
    rm: row.rm,
    nama: row.nama,
    jenis_kelamin: row.jenis_kelamin,
    tanggal_lahir: serializeDate(row.tanggal_lahir),
    alamat: row.alamat,
    telepon: row.telepon,
    bb: serializeNumber(row.bb),
    tb: serializeNumber(row.tb),
    faktor_aktivitas: serializeNumber(row.faktor_aktivitas),
    keluhan_awal: row.keluhan_awal ?? '',
    created_at: row.created_at,
  };
}

export function serializeKunjungan(row: any) {
  return {
    id: serializeId(row.id),
    pasien_id: serializeId(row.pasien_rs_id),
    pasien_nama: row.pasien_nama,
    pasien_rm: row.pasien_rm,
    pasien_jk: row.pasien_jk,
    pasien_tgl_lahir: serializeDate(row.pasien_tgl_lahir),
    dokter_id: serializeId(row.dokter_id),
    dokter_nama: row.dokter_nama,
    tanggal: serializeDate(row.tanggal),
    slot_mulai: serializeTime(row.slot_mulai),
    bb: serializeNumber(row.bb),
    tb: serializeNumber(row.tb),
    faktor_aktivitas: serializeNumber(row.faktor_aktivitas),
    keluhan_awal: row.keluhan_awal,
    jenis_rawat: row.jenis_rawat,
    status: row.status,
    nomor_antrean: serializeNumber(row.nomor_antrean),
  };
}

export function serializeDiagnosis(row: any) {
  return {
    id: serializeId(row.id),
    kunjungan_id: serializeId(row.kunjungan_id),
    diagnosis_utama: row.diagnosis_utama,
    kode_icd10: row.kode_icd10,
    status_alergi: row.status_alergi,
    alergi: row.alergi,
    status_pantangan: row.status_pantangan,
    pantangan: row.pantangan,
    tekstur: row.tekstur,
    kalori_manual: serializeNumber(row.kalori_manual),
    status: row.status,
    final_at: row.final_at,
  };
}

export function serializeRekamMedis(row: any) {
  return {
    id: serializeId(row.id),
    kunjungan_id: serializeId(row.kunjungan_id),
    keluhan_utama: row.keluhan_utama,
    riwayat_penyakit: row.riwayat_penyakit,
    pemeriksaan_fisik: row.pemeriksaan_fisik,
    tanda_vital: row.tanda_vital,
    pemeriksaan_penunjang: row.pemeriksaan_penunjang,
    pengobatan: row.pengobatan,
    rencana_tindak_lanjut: row.rencana_tindak_lanjut,
    indikasi_rawat_inap: row.indikasi_rawat_inap,
    status: row.status,
    final_at: row.final_at,
  };
}

export function serializeJadwalDokter(row: any) {
  return {
    id: serializeId(row.id),
    dokter_id: serializeId(row.dokter_id),
    dokter_nama: row.dokter_nama,
    hari: serializeNumber(row.hari),
    jam_mulai: serializeTime(row.jam_mulai),
    jam_selesai: serializeTime(row.jam_selesai),
    durasi_slot_menit: serializeNumber(row.durasi_slot_menit),
    aktif: row.aktif,
  };
}

export function serializeRuangan(row: any) {
  return {
    id: serializeId(row.id),
    kode: row.kode,
    nama: row.nama,
    kelas: row.kelas,
    aktif: row.aktif,
    kapasitas: serializeNumber(row.kapasitas),
    terisi: serializeNumber(row.terisi),
  };
}

export function serializeTempatTidur(row: any) {
  return {
    id: serializeId(row.id),
    ruangan_id: serializeId(row.ruangan_id),
    ruangan_nama: row.ruangan_nama,
    nomor: row.nomor,
    aktif: row.aktif,
    terisi: row.terisi ?? false,
  };
}

export function serializeLaporanKondisi(row: any) {
  return {
    id: serializeId(row.id),
    kunjungan_id: serializeId(row.kunjungan_id),
    pasien_nama: row.pasien_nama,
    info: row.info,
    tanggal: serializeDate(row.tanggal),
    waktu: serializeTime(row.waktu),
    status: row.status,
  };
}

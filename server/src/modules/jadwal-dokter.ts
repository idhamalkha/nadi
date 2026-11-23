import { pool } from '../db/pool.js';
import { ValidationError, NotFoundError } from '../http/errors.js';
import { serializeJadwalDokter } from '../serializers/index.js';

export async function getJadwalDokter(dokterId?: string) {
  const result = await pool.query(
    `SELECT j.*, p.nama AS dokter_nama FROM jadwal_dokter j
     JOIN profiles p ON p.id = j.dokter_id
     WHERE j.deleted_at IS NULL AND j.aktif = true
     ${dokterId ? 'AND j.dokter_id = $1' : ''}
     ORDER BY j.dokter_id, j.hari, j.jam_mulai`,
    dokterId ? [dokterId] : []
  );
  return result.rows.map(serializeJadwalDokter);
}

// Dapatkan slot yang tersedia untuk dokter tertentu di tanggal tertentu
export async function getSlotTersedia(dokterId: string, tanggal: string) {
  const tgl = new Date(tanggal);
  const hari = tgl.getDay() === 0 ? 7 : tgl.getDay();

  const jadwal = await pool.query(
    `SELECT jam_mulai, jam_selesai, durasi_slot_menit FROM jadwal_dokter
     WHERE dokter_id = $1 AND hari = $2 AND aktif = true AND deleted_at IS NULL`,
    [dokterId, hari]
  );
  if (!jadwal.rows.length) return [];

  // Slot yang sudah terpesan
  const terpesan = await pool.query(
    `SELECT slot_mulai FROM kunjungan
     WHERE dokter_id = $1 AND tanggal = $2 AND deleted_at IS NULL AND status <> 'Dibatalkan'`,
    [dokterId, tanggal]
  );
  const terpesanSet = new Set(terpesan.rows.map((r: any) => String(r.slot_mulai).substring(0, 5)));

  const slots: string[] = [];
  for (const j of jadwal.rows) {
    const [hMulai, mMulai] = String(j.jam_mulai).split(':').map(Number);
    const [hSelesai, mSelesai] = String(j.jam_selesai).split(':').map(Number);
    const durasi = Number(j.durasi_slot_menit);
    let cur = hMulai * 60 + mMulai;
    const akhir = hSelesai * 60 + mSelesai;
    while (cur + durasi <= akhir) {
      const jam = `${String(Math.floor(cur / 60)).padStart(2, '0')}:${String(cur % 60).padStart(2, '0')}`;
      if (!terpesanSet.has(jam)) slots.push(jam);
      cur += durasi;
    }
  }
  return slots;
}

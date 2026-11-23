import { pool } from '../db/pool.js';
import { ValidationError, NotFoundError } from '../http/errors.js';
import { serializeLaporanKondisi } from '../serializers/index.js';

export async function getAllLaporan(kunjunganId?: string) {
  const result = await pool.query(
    `SELECT lk.*, p.nama AS pasien_nama
     FROM laporan_kondisi_nadi lk
     JOIN kunjungan k ON k.id = lk.kunjungan_id
     JOIN pasien_rs p ON p.id = k.pasien_rs_id
     WHERE lk.deleted_at IS NULL
     ${kunjunganId ? 'AND lk.kunjungan_id = $1' : ''}
     ORDER BY lk.tanggal DESC, lk.waktu DESC`,
    kunjunganId ? [kunjunganId] : []
  );
  return result.rows.map(serializeLaporanKondisi);
}

export async function createLaporan(data: any, userId?: string) {
  const wajib = ['kunjungan_id', 'info', 'tanggal', 'waktu'];
  const kosong = wajib.filter(f => !String(data?.[f] ?? '').trim());
  if (kosong.length) throw new ValidationError(`Field wajib belum diisi: ${kosong.join(', ')}.`, kosong[0]);

  const result = await pool.query(
    `INSERT INTO laporan_kondisi_nadi (kunjungan_id, info, tanggal, waktu, status, created_by)
     VALUES ($1,$2,$3,$4,'Baru',$5) RETURNING *`,
    [data.kunjungan_id, data.info, data.tanggal, data.waktu,
     userId === 'demo-user' ? null : userId || null]
  );

  // Sinkronisasi ke laporan_kondisi NutriCare agar ahli gizi bisa melihat
  void syncToNutricare(result.rows[0]).catch(() => {});

  const joined = await pool.query(
    `SELECT lk.*, p.nama AS pasien_nama FROM laporan_kondisi_nadi lk
     JOIN kunjungan k ON k.id = lk.kunjungan_id
     JOIN pasien_rs p ON p.id = k.pasien_rs_id
     WHERE lk.id = $1`,
    [result.rows[0].id]
  );
  return serializeLaporanKondisi(joined.rows[0]);
}

async function syncToNutricare(row: any) {
  // Cari pasien_id NutriCare berdasarkan kunjungan → pasien_rs → rm → pasien.rm
  const pasien = await pool.query(
    `SELECT p.id FROM pasien p
     JOIN pasien_rs prs ON lower(prs.rm) = lower(p.rm)
     JOIN kunjungan k ON k.pasien_rs_id = prs.id
     WHERE k.id = $1 AND p.deleted_at IS NULL`,
    [row.kunjungan_id]
  );
  if (!pasien.rows.length) return; // pasien belum di NutriCare (rawat jalan)
  const pasienId = pasien.rows[0].id;

  await pool.query(
    `INSERT INTO laporan_kondisi (pasien_id, info, tanggal, waktu, status)
     VALUES ($1,$2,$3,$4,'Baru')
     ON CONFLICT DO NOTHING`,
    [pasienId, row.info, row.tanggal, row.waktu]
  );
}

export async function updateLaporan(id: string, data: any) {
  const allowed = ['info', 'status'];
  const fields: string[] = [];
  const values: any[] = [];
  let n = 1;
  for (const f of allowed) {
    if (data[f] !== undefined) { fields.push(`${f} = $${n++}`); values.push(data[f]); }
  }
  if (!fields.length) throw new ValidationError('Tidak ada field yang diubah.');
  values.push(id);
  const result = await pool.query(
    `UPDATE laporan_kondisi_nadi SET ${fields.join(', ')}
     WHERE id = $${n} AND deleted_at IS NULL RETURNING *`,
    values
  );
  if (!result.rows.length) throw new NotFoundError('Laporan tidak ditemukan.');
  const joined = await pool.query(
    `SELECT lk.*, p.nama AS pasien_nama FROM laporan_kondisi_nadi lk
     JOIN kunjungan k ON k.id = lk.kunjungan_id
     JOIN pasien_rs p ON p.id = k.pasien_rs_id
     WHERE lk.id = $1`,
    [result.rows[0].id]
  );
  return serializeLaporanKondisi(joined.rows[0]);
}

export async function deleteLaporan(id: string, userId: string) {
  const result = await pool.query(
    'UPDATE laporan_kondisi_nadi SET deleted_at=now(), deleted_by=$1 WHERE id=$2 AND deleted_at IS NULL',
    [userId === 'demo-user' ? null : userId, id]
  );
  if (!result.rowCount) throw new NotFoundError('Laporan tidak ditemukan.');
}

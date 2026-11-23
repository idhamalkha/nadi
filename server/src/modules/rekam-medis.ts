import { pool } from '../db/pool.js';
import { ValidationError, NotFoundError } from '../http/errors.js';
import { serializeRekamMedis } from '../serializers/index.js';

function validateRekamMedisFinal(data: any) {
  const wajib = ['keluhan_utama', 'riwayat_penyakit', 'pemeriksaan_fisik', 'pengobatan', 'rencana_tindak_lanjut'];
  for (const f of wajib) {
    if (!String(data[f] || '').trim())
      throw new ValidationError(`Field wajib rekam medis belum diisi: ${f}.`, f);
  }
}

export async function getRekamMedis(kunjunganId: string) {
  const result = await pool.query('SELECT * FROM rekam_medis WHERE kunjungan_id = $1', [kunjunganId]);
  if (!result.rows.length) throw new NotFoundError('Rekam medis tidak ditemukan.');
  return serializeRekamMedis(result.rows[0]);
}

export async function updateRekamMedis(kunjunganId: string, data: any, isFinal: boolean, userId: string) {
  if (isFinal) validateRekamMedisFinal(data);

  const existing = await pool.query('SELECT id, status FROM rekam_medis WHERE kunjungan_id = $1', [kunjunganId]);
  if (!existing.rows.length) throw new NotFoundError('Rekam medis tidak ditemukan.');
  const prev = existing.rows[0];

  // Simpan revisi jika sudah Final
  if (prev.status === 'Final') {
    await pool.query(
      `INSERT INTO revisi_klinis (entitas, entitas_id, nomor_revisi, snapshot, alasan, dibuat_oleh)
       SELECT 'rekam_medis', id,
              COALESCE((SELECT max(nomor_revisi) FROM revisi_klinis WHERE entitas='rekam_medis' AND entitas_id=$1), 0) + 1,
              row_to_json(rekam_medis.*), $2, $3
       FROM rekam_medis WHERE id = $1`,
      [prev.id, data.alasan_revisi || '', userId === 'demo-user' ? null : userId]
    );
  }

  const allowed = ['keluhan_utama', 'riwayat_penyakit', 'pemeriksaan_fisik', 'tanda_vital', 'pemeriksaan_penunjang', 'pengobatan', 'rencana_tindak_lanjut', 'indikasi_rawat_inap'];
  const fields: string[] = [];
  const values: any[] = [];
  let n = 1;
  for (const f of allowed) {
    if (data[f] !== undefined) { fields.push(`${f} = $${n++}`); values.push(data[f]); }
  }

  if (isFinal) {
    fields.push(`status = 'Final'`, `final_at = now()`, `final_oleh = $${n++}`);
    values.push(userId === 'demo-user' ? null : userId);
  } else {
    fields.push(`status = 'Draf'`);
  }

  if (!fields.length) throw new ValidationError('Tidak ada field yang diubah.');
  values.push(prev.id);

  const result = await pool.query(
    `UPDATE rekam_medis SET ${fields.join(', ')} WHERE id = $${n} RETURNING *`,
    values
  );

  // Catat di audit_log
  void pool.query(
    `INSERT INTO audit_log (user_id, role, aksi, entitas, entitas_id, sesudah)
     VALUES ($1, $2, $3, 'rekam_medis', $4, $5)`,
    [userId === 'demo-user' ? null : userId, 'dokter', isFinal ? 'finalisasi' : 'update',
     prev.id, JSON.stringify(result.rows[0])]
  ).catch(() => {});

  return serializeRekamMedis(result.rows[0]);
}

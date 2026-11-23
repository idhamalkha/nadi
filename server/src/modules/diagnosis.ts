import { pool, transaction } from '../db/pool.js';
import { ValidationError, NotFoundError } from '../http/errors.js';
import { serializeDiagnosis } from '../serializers/index.js';

// Lima syarat diagnosis Final (dari 01-kebutuhan-produk.md)
function validateDiagnosisFinal(data: any) {
  if (!String(data.diagnosis_utama || '').trim())
    throw new ValidationError('Diagnosis utama wajib diisi.', 'diagnosis_utama');
  if (!['Ada', 'Tidak ada'].includes(data.status_alergi))
    throw new ValidationError("Status alergi harus 'Ada' atau 'Tidak ada'. 'Belum diketahui' tidak bisa final.", 'status_alergi');
  if (data.status_alergi === 'Ada' && !String(data.alergi || '').trim())
    throw new ValidationError("Jika status alergi 'Ada', alergen wajib diisi.", 'alergi');
  if (!['Ada', 'Tidak ada'].includes(data.status_pantangan))
    throw new ValidationError("Status pantangan harus 'Ada' atau 'Tidak ada'.", 'status_pantangan');
  if (!['Biasa', 'Lunak', 'Bubur', 'Cair'].includes(data.tekstur))
    throw new ValidationError('Tekstur diet wajib dipilih (Biasa/Lunak/Bubur/Cair).', 'tekstur');
}

export async function getDiagnosisByKunjungan(kunjunganId: string, role: string) {
  const result = await pool.query(
    `SELECT d.* FROM diagnosis_pasien d
     WHERE d.kunjungan_id = $1
     ${role === 'perawat' ? "AND d.status = 'Final'" : ''}`,
    [kunjunganId]
  );
  if (!result.rows.length) throw new NotFoundError('Diagnosis tidak ditemukan.');
  return serializeDiagnosis(result.rows[0]);
}

export async function updateDiagnosis(kunjunganId: string, data: any, isFinal: boolean, userId: string) {
  if (isFinal) validateDiagnosisFinal(data);

  const existing = await pool.query(
    'SELECT id, status FROM diagnosis_pasien WHERE kunjungan_id = $1',
    [kunjunganId]
  );
  if (!existing.rows.length) throw new NotFoundError('Diagnosis tidak ditemukan.');

  const prev = existing.rows[0];

  // Simpan revisi jika sudah Final
  if (prev.status === 'Final') {
    await pool.query(
      `INSERT INTO revisi_klinis (entitas, entitas_id, nomor_revisi, snapshot, alasan, dibuat_oleh)
       SELECT 'diagnosis', id,
              COALESCE((SELECT max(nomor_revisi) FROM revisi_klinis WHERE entitas='diagnosis' AND entitas_id=$1), 0) + 1,
              row_to_json(diagnosis_pasien.*), $2, $3
       FROM diagnosis_pasien WHERE id = $1`,
      [prev.id, data.alasan_revisi || '', userId === 'demo-user' ? null : userId]
    );
  }

  const allowed = ['diagnosis_utama', 'kode_icd10', 'status_alergi', 'alergi', 'status_pantangan', 'pantangan', 'tekstur', 'kalori_manual', 'jenis_rawat'];
  const fields: string[] = [];
  const values: any[] = [];
  let n = 1;
  for (const f of allowed) {
    if (data[f] !== undefined) { fields.push(`${f} = $${n++}`); values.push(data[f]); }
  }

  if (isFinal) {
    fields.push(`status = 'Final'`);
    fields.push(`final_at = now()`);
    fields.push(`final_oleh = $${n++}`);
    values.push(userId === 'demo-user' ? null : userId);

    // Jika rawat inap, pindahkan kunjungan ke Menunggu Kamar
    if (data.jenis_rawat === 'Inap') {
      await pool.query(
        `UPDATE kunjungan SET jenis_rawat = 'Inap', status = 'Menunggu Kamar'
         WHERE id = $1 AND status IN ('Dalam Pemeriksaan','Selesai Diagnosis') AND deleted_at IS NULL`,
        [kunjunganId]
      );
      // Notifikasi ke perawat (in-app, pola NutriCare)
      void notifikasiMenungguKamar(kunjunganId).catch(() => {});
    }
  } else {
    fields.push(`status = 'Draf'`);
  }

  if (!fields.length) throw new ValidationError('Tidak ada field yang diubah.');
  values.push(prev.id);

  const result = await pool.query(
    `UPDATE diagnosis_pasien SET ${fields.join(', ')} WHERE id = $${n} RETURNING *`,
    values
  );
  return serializeDiagnosis(result.rows[0]);
}

async function notifikasiMenungguKamar(kunjunganId: string) {
  const info = await pool.query(
    `SELECT p.nama, p.rm, pr_dokter.nama AS dokter_nama
     FROM kunjungan k
     JOIN pasien_rs p ON p.id = k.pasien_rs_id
     JOIN profiles pr_dokter ON pr_dokter.id = k.dokter_id
     WHERE k.id = $1`,
    [kunjunganId]
  );
  if (!info.rows.length) return;
  const row = info.rows[0];

  // Ambil semua perawat aktif
  const perawat = await pool.query(
    "SELECT id FROM profiles WHERE role = 'perawat' AND aktif = true"
  );
  if (!perawat.rows.length) return;

  const vals = perawat.rows.map((_: any, i: number) => `($${i * 5 + 1},'perawat','kamar','Pasien menunggu kamar',$${i * 5 + 2},$${i * 5 + 3},$${i * 5 + 4},$${i * 5 + 5})`).join(',');
  const params: any[] = [];
  for (const p of perawat.rows) {
    params.push(
      p.id,
      `${row.nama} (${row.rm}) siap ditempatkan kamar. Diagnosis oleh ${row.dokter_nama}.`,
      '/pages/perawat.html#kamar',
      JSON.stringify({ kind: 'kamar', pasien: row.nama, rm: row.rm }),
      null
    );
  }
  await pool.query(
    `INSERT INTO notifications (user_id, role, type, title, body, link, detail, read_at) VALUES ${vals}`,
    params
  );
}

import { pool, transaction } from '../db/pool.js';
import { ValidationError, NotFoundError } from '../http/errors.js';
import { serializePasienRs } from '../serializers/index.js';

// Format RM: RS-YYYY-NNNNNN (contoh: RS-2026-000001)
async function generateRM(): Promise<string> {
  const year = new Date().getFullYear();
  const result = await pool.query(
    `SELECT rm FROM pasien_rs
     WHERE rm LIKE $1 AND deleted_at IS NULL
     ORDER BY rm DESC LIMIT 1`,
    [`RS-${year}-%`]
  );
  let nomor = 1;
  if (result.rows.length > 0) {
    const last = result.rows[0].rm as string;
    const parts = last.split('-');
    nomor = parseInt(parts[2] || '0', 10) + 1;
  }
  return `RS-${year}-${String(nomor).padStart(6, '0')}`;
}

export async function getAllPasienRs() {
  const result = await pool.query(
    'SELECT * FROM pasien_rs WHERE deleted_at IS NULL ORDER BY created_at DESC'
  );
  return result.rows.map(serializePasienRs);
}

export async function getPasienRsById(id: string) {
  const result = await pool.query('SELECT * FROM pasien_rs WHERE id = $1 AND deleted_at IS NULL', [id]);
  if (!result.rows.length) throw new NotFoundError('Pasien tidak ditemukan.');
  return serializePasienRs(result.rows[0]);
}

export async function createPasienRs(data: any, userId?: string) {
  const wajib = ['nama', 'jenis_kelamin', 'tanggal_lahir', 'bb', 'tb', 'faktor_aktivitas'];
  const kosong = wajib.filter(f => !String(data?.[f] ?? '').trim());
  if (kosong.length) throw new ValidationError(`Field wajib belum diisi: ${kosong.join(', ')}.`, kosong[0]);
  if (!['L', 'P'].includes(data.jenis_kelamin)) throw new ValidationError('Jenis kelamin harus L atau P.', 'jenis_kelamin');

  const rm = await generateRM();
  const result = await pool.query(
    `INSERT INTO pasien_rs (rm, nama, jenis_kelamin, tanggal_lahir, alamat, telepon,
                            bb, tb, faktor_aktivitas, keluhan_awal, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [rm, data.nama, data.jenis_kelamin, data.tanggal_lahir, data.alamat || '', data.telepon || '',
     data.bb, data.tb, data.faktor_aktivitas, data.keluhan_awal || '',
     userId === 'demo-user' ? null : userId || null]
  );
  return serializePasienRs(result.rows[0]);
}

export async function updatePasienRs(id: string, data: any) {
  const allowed = ['nama', 'jenis_kelamin', 'tanggal_lahir', 'alamat', 'telepon', 'bb', 'tb', 'faktor_aktivitas', 'keluhan_awal'];
  const fields: string[] = [];
  const values: any[] = [];
  let n = 1;
  for (const f of allowed) {
    if (data[f] !== undefined) { fields.push(`${f} = $${n++}`); values.push(data[f]); }
  }
  if (!fields.length) throw new ValidationError('Tidak ada field yang diubah.');
  values.push(id);
  const result = await pool.query(
    `UPDATE pasien_rs SET ${fields.join(', ')} WHERE id = $${n} AND deleted_at IS NULL RETURNING *`,
    values
  );
  if (!result.rows.length) throw new NotFoundError('Pasien tidak ditemukan.');
  return serializePasienRs(result.rows[0]);
}

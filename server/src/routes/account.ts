import { FastifyInstance } from 'fastify';
import { createClient } from '@supabase/supabase-js';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { ValidationError, NotFoundError, UnauthorizedError } from '../http/errors.js';

function getAdminClient() {
  if (!config.supabase.url || !config.supabase.serviceRoleKey) {
    throw new Error('Supabase client belum dikonfigurasi');
  }
  return createClient(config.supabase.url, config.supabase.serviceRoleKey);
}

export async function accountRoutes(app: FastifyInstance) {
  app.get('/me', async (req, reply) => {
    const { id, role } = req.user;
    if (id === 'demo-user') {
      return reply.send({ id, role, nama: req.user.nama, email: `${role}@nadi.internal`, telepon: '' });
    }
    const result = await pool.query(
      `SELECT p.id, p.role, p.nama, p.telepon, u.email
       FROM profiles p LEFT JOIN auth.users u ON u.id = p.id
       WHERE p.id = $1 AND p.aktif = true`,
      [id]
    );
    if (!result.rows.length) throw new NotFoundError('Profil tidak ditemukan.');
    const r = result.rows[0];
    return reply.send({ id: String(r.id), role: r.role, nama: r.nama, email: r.email || '', telepon: r.telepon });
  });

  app.patch('/me', async (req: any, reply) => {
    if (req.user.id === 'demo-user') throw new ValidationError('Profil demo tidak dapat diubah.');
    const { nama, telepon } = req.body as any;
    if (!String(nama || '').trim()) throw new ValidationError('Nama wajib diisi.', 'nama');
    const result = await pool.query(
      'UPDATE profiles SET nama=$1, telepon=$2 WHERE id=$3 AND aktif=true RETURNING id,role,nama,telepon',
      [nama, telepon || '', req.user.id]
    );
    if (!result.rows.length) throw new NotFoundError('Profil tidak ditemukan.');
    return reply.send(result.rows[0]);
  });

  app.post('/me/password', async (req: any, reply) => {
    if (req.user.id === 'demo-user') throw new ValidationError('Password demo tidak dapat diubah.');
    const { lama, baru, ulang } = req.body as any;
    if (!lama) throw new ValidationError('Kata sandi lama wajib diisi.', 'lama');
    if (String(baru || '').length < 8) throw new ValidationError('Kata sandi baru minimal 8 karakter.', 'baru');
    if (baru !== ulang) throw new ValidationError('Konfirmasi kata sandi tidak sama.', 'ulang');
    const r = await pool.query('SELECT u.email FROM profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=$1', [req.user.id]);
    if (!r.rows.length) throw new NotFoundError('Profil tidak ditemukan.');
    const admin = getAdminClient();
    const { error } = await admin.auth.signInWithPassword({ email: r.rows[0].email, password: lama });
    if (error) throw new UnauthorizedError('Kata sandi lama salah.');
    const { error: upd } = await admin.auth.admin.updateUserById(req.user.id, { password: baru });
    if (upd) throw new ValidationError('Kata sandi tidak dapat diperbarui.');
    return reply.status(204).send();
  });

  app.get('/notifications', async (req, reply) => {
    const result = await pool.query(
      `SELECT id, type, title, body, link, detail, read_at, created_at
       FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [req.user.id === 'demo-user' ? '00000000-0000-0000-0000-000000000000' : req.user.id]
    );
    return reply.send(result.rows);
  });

  app.patch('/notifications/:id/read', async (req: any, reply) => {
    await pool.query(
      'UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.id]
    );
    return reply.status(204).send();
  });
}

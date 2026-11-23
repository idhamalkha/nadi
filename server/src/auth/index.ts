import { createClient } from '@supabase/supabase-js';
import { createHash } from 'crypto';
import { config } from '../config.js';
import { UnauthorizedError } from '../http/errors.js';
import { pool } from '../db/pool.js';

const TOKEN_TTL_MS = Number(process.env.AUTH_CACHE_TTL_MS || 60000);
const tokenCache = new Map<string, { user: AuthUser; expires: number }>();
const tokenKey = (token: string) => createHash('sha256').update(token).digest('hex');

let _supabase: ReturnType<typeof createClient> | null = null;
function getSupabase() {
  if (!_supabase) {
    if (!config.supabase.url || !config.supabase.serviceRoleKey) {
      throw new Error('Supabase client belum dikonfigurasi');
    }
    _supabase = createClient(config.supabase.url, config.supabase.serviceRoleKey);
  }
  return _supabase;
}

export type AuthUser = {
  id: string;
  role: 'perawat' | 'dokter';
  nama: string;
  email?: string;
};

const VALID_ROLES: AuthUser['role'][] = ['perawat', 'dokter'];

// Mode demo: baca role dari header X-Nadi-Role
export function getDemoUser(roleHeader: string | undefined): AuthUser {
  if (!roleHeader) throw new UnauthorizedError('Header X-Nadi-Role wajib diisi.');
  if (!VALID_ROLES.includes(roleHeader as any)) throw new UnauthorizedError('Role tidak valid untuk Nadi.');
  return {
    id: 'demo-user',
    role: roleHeader as AuthUser['role'],
    nama: roleHeader === 'dokter' ? 'Dokter Demo' : 'Perawat Demo',
  };
}

// Mode strict: validasi Bearer token Supabase
export async function getAuthUser(token: string): Promise<AuthUser> {
  const cacheKey = tokenKey(token);
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.user;

  const { data, error } = await getSupabase().auth.getUser(token);
  if (error || !data?.user) throw new UnauthorizedError('Token tidak valid.');

  const result = await pool.query(
    'SELECT id, role, nama FROM profiles WHERE id = $1 AND aktif = true',
    [data.user.id]
  );
  if (!result.rows.length) throw new UnauthorizedError('Profil pengguna tidak ditemukan.');

  const profile = result.rows[0];
  if (!VALID_ROLES.includes(profile.role)) {
    throw new UnauthorizedError('Akun ini tidak memiliki akses ke Nadi.');
  }

  const user: AuthUser = { id: profile.id, role: profile.role, nama: profile.nama, email: data.user.email };
  if (tokenCache.size > 500) tokenCache.clear();
  tokenCache.set(cacheKey, { user, expires: Date.now() + TOKEN_TTL_MS });
  return user;
}

export function revokeToken(token: string) {
  tokenCache.delete(tokenKey(token));
}

export async function login(params: { username: string; password: string }) {
  const result = await pool.query(
    `SELECT p.id, p.role, p.nama, p.username, u.email
     FROM profiles p JOIN auth.users u ON u.id = p.id
     WHERE (lower(p.username) = lower($1) OR lower(u.email) = lower($1)) AND p.aktif = true`,
    [params.username]
  );
  if (result.rows.length > 1) throw new UnauthorizedError('Identitas akun tidak unik.');
  if (!result.rows.length) throw new UnauthorizedError('Username tidak ditemukan.');

  const profile = result.rows[0];
  if (!VALID_ROLES.includes(profile.role)) throw new UnauthorizedError('Akun ini tidak memiliki akses ke Nadi.');

  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: profile.email,
    password: params.password,
  });
  if (error || !data.session) throw new UnauthorizedError('Username atau password salah.');

  return {
    user: { id: profile.id, role: profile.role, nama: profile.nama, email: profile.email },
    token: data.session.access_token,
  };
}

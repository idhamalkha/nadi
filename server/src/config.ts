import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { existsSync } from 'fs';

const currentFile = typeof __filename !== 'undefined' ? __filename : fileURLToPath(import.meta.url);
const __dirname = dirname(currentFile);

const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(__dirname, '../.env'),
  resolve(__dirname, '../../.env'),
];
const envFile = envCandidates.find((c) => existsSync(c));
if (envFile) dotenv.config({ path: envFile });

export const config = {
  node_env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3018', 10),

  supabase: {
    url: process.env.SUPABASE_URL || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  },

  database: {
    url: process.env.DATABASE_URL || '',
  },

  auth: {
    mode: (process.env.AUTH_MODE || 'demo') as 'demo' | 'strict',
  },

  seed: {
    demoPassword: process.env.SEED_DEMO_PASSWORD || '',
  },

  admin: {
    apiKey: process.env.ADMIN_API_KEY || '',
  },
};

if (config.node_env === 'production' && config.auth.mode === 'demo') {
  throw new Error('AUTH_MODE=demo tidak boleh dipakai di production');
}

export function assertRequiredConfig() {
  if (!config.supabase.url || !config.supabase.serviceRoleKey) {
    throw new Error('SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi');
  }
  if (!config.database.url) {
    throw new Error('DATABASE_URL wajib diisi');
  }
}

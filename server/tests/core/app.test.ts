import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildApp } from '../../src/app.js';
import { pool } from '../../src/db/pool.js';

describe('server health', () => {
  beforeEach(() => {
    vi.spyOn(pool, 'query').mockImplementation(async () => ({ rows: [], rowCount: 0 } as any));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('health check tanpa credentials', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok', app: 'nadi' });
    await app.close();
  });

  it('wajib auth untuk endpoint API', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/pasien' });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('demo mode: role dokter diterima', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'GET', url: '/api/pasien',
      headers: { 'x-nadi-role': 'dokter' },
    });
    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('demo mode: role ahli-gizi ditolak (bukan peran Nadi)', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'GET', url: '/api/pasien',
      headers: { 'x-nadi-role': 'ahli-gizi' },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

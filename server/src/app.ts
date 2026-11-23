import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCors from '@fastify/cors';
import fastifyCompress from '@fastify/compress';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';
import { config } from './config.js';
import { formatError, UnauthorizedError } from './http/errors.js';
import { getDemoUser, getAuthUser } from './auth/index.js';
import { pool } from './db/pool.js';

// Routes
import { authRoutes } from './routes/auth.js';
import { pasienRsRoutes } from './routes/pasien-rs.js';
import { kunjunganRoutes } from './routes/kunjungan.js';
import { diagnosisRoutes } from './routes/diagnosis.js';
import { rekamMedisRoutes } from './routes/rekam-medis.js';
import { kamarRoutes } from './routes/kamar.js';
import { jadwalDokterRoutes } from './routes/jadwal-dokter.js';
import { laporanKondisiRoutes } from './routes/laporan-kondisi.js';
import { accountRoutes } from './routes/account.js';

const currentFile = typeof __filename !== 'undefined' ? __filename : fileURLToPath(import.meta.url);
const __dirname = dirname(currentFile);

export function buildApp() {
  const app = Fastify({ logger: config.node_env === 'development' });

  // CORS
  const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map(v => v.trim()).filter(Boolean);
  app.register(fastifyCors, {
    origin: corsOrigins.length > 0 ? corsOrigins : config.node_env === 'production' ? false : true,
    credentials: true,
  });

  app.register(fastifyCompress, { global: true, threshold: 1024, encodings: ['gzip', 'deflate'] });

  // Static files (public/)
  const rootCandidates = [join(__dirname, '../../'), join(__dirname, '../../../'), process.cwd()];
  const projectRoot = rootCandidates.find(d => existsSync(join(d, 'public'))) || rootCandidates[0];

  app.register(fastifyStatic, {
    root: join(projectRoot, 'public'),
    prefix: '/',
    index: ['index.html'],
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  });

  // Auth middleware
  app.decorateRequest('user', null);

  app.addHook('preHandler', async (request, reply) => {
    const publicPaths = ['/api/health', '/api/auth/login', '/api/auth/logout'];
    const isPublic = publicPaths.some(p => request.url.startsWith(p));
    if (!request.url.startsWith('/api') || isPublic) return;

    try {
      const authHeader = request.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        request.user = await getAuthUser(authHeader.substring(7));
      } else if (config.auth.mode === 'demo') {
        request.user = getDemoUser(request.headers['x-nadi-role'] as string);
      } else {
        throw new UnauthorizedError('Token wajib diisi.');
      }
    } catch (error: any) {
      const formatted = formatError(error);
      return reply.status(formatted.statusCode).send(formatted.body);
    }
  });

  // Security headers + no-store for API
  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'SAMEORIGIN');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (request.url.startsWith('/api')) reply.header('Cache-Control', 'no-store');
    return payload;
  });

  // Global error handler
  app.setErrorHandler((error, _request, reply) => {
    const formatted = formatError(error);
    reply.status(formatted.statusCode).send(formatted.body);
  });

  // Health check
  app.get('/api/health', async () => ({ status: 'ok', app: 'nadi', mode: config.auth.mode }));

  // Register routes
  app.register(authRoutes, { prefix: '/api/auth' });
  app.register(pasienRsRoutes, { prefix: '/api/pasien' });
  app.register(kunjunganRoutes, { prefix: '/api/kunjungan' });
  app.register(diagnosisRoutes, { prefix: '/api/diagnosis' });
  app.register(rekamMedisRoutes, { prefix: '/api/rekam-medis' });
  app.register(kamarRoutes, { prefix: '/api/kamar' });
  app.register(jadwalDokterRoutes, { prefix: '/api/jadwal-dokter' });
  app.register(laporanKondisiRoutes, { prefix: '/api/laporan-kondisi' });
  app.register(accountRoutes, { prefix: '/api' });

  return app;
}

export async function startServer() {
  const app = buildApp();
  const hosts = config.node_env === 'production' ? ['127.0.0.1'] : ['::', '0.0.0.0'];
  for (const host of hosts) {
    try {
      await app.listen({ port: config.port, host });
      console.log(`✅ Nadi berjalan di http://localhost:${config.port} (${host})`);
      console.log(`✅ Auth mode: ${config.auth.mode}`);
      const warm = Number(process.env.DB_WARM_CONNECTIONS || 2);
      await Promise.all(Array.from({ length: warm }, () => pool.query('SELECT 1').catch(() => undefined)));
      console.log(`✅ Database siap`);
      return;
    } catch (err) {
      if (host === '0.0.0.0') { app.log.error(err); process.exit(1); }
    }
  }
}

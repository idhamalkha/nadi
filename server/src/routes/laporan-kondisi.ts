import { FastifyInstance } from 'fastify';
import { requirePermission } from '../rbac.js';
import * as m from '../modules/laporan-kondisi.js';

export async function laporanKondisiRoutes(app: FastifyInstance) {
  app.get('/', async (req: any, reply) => {
    requirePermission(req.user.role, 'laporan_kondisi', 'read');
    const { kunjungan_id } = req.query as any;
    return reply.send(await m.getAllLaporan(kunjungan_id));
  });

  app.post('/', async (req: any, reply) => {
    requirePermission(req.user.role, 'laporan_kondisi', 'create');
    return reply.status(201).send(await m.createLaporan(req.body, req.user.id));
  });

  app.patch('/:id', async (req: any, reply) => {
    requirePermission(req.user.role, 'laporan_kondisi', 'update');
    return reply.send(await m.updateLaporan(req.params.id, req.body));
  });

  app.delete('/:id', async (req: any, reply) => {
    requirePermission(req.user.role, 'laporan_kondisi', 'delete');
    await m.deleteLaporan(req.params.id, req.user.id);
    return reply.status(204).send();
  });
}

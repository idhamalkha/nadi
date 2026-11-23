import { FastifyInstance } from 'fastify';
import { requirePermission } from '../rbac.js';
import * as m from '../modules/kunjungan.js';

export async function kunjunganRoutes(app: FastifyInstance) {
  app.get('/', async (req: any, reply) => {
    requirePermission(req.user.role, 'kunjungan', 'read');
    const { dokter_id, tanggal } = req.query as any;
    // Dokter hanya melihat antrean sendiri
    const dokterId = req.user.role === 'dokter' ? req.user.id : dokter_id;
    return reply.send(await m.getAntrean(dokterId, tanggal));
  });

  app.get('/:id', async (req: any, reply) => {
    requirePermission(req.user.role, 'kunjungan', 'read');
    return reply.send(await m.getKunjunganById(req.params.id));
  });

  app.post('/', async (req: any, reply) => {
    requirePermission(req.user.role, 'kunjungan', 'create');
    return reply.status(201).send(await m.createKunjungan(req.body, req.user.id));
  });

  // Dokter: mulai sesi
  app.patch('/:id/mulai', async (req: any, reply) => {
    requirePermission(req.user.role, 'kunjungan', 'action');
    return reply.send(await m.mulaiSesi(req.params.id));
  });

  // Dokter: selesaikan sesi
  app.patch('/:id/selesai', async (req: any, reply) => {
    requirePermission(req.user.role, 'kunjungan', 'action');
    return reply.send(await m.selesaikanSesi(req.params.id, req.user.id));
  });

  // Perawat: batalkan kunjungan
  app.delete('/:id', async (req: any, reply) => {
    requirePermission(req.user.role, 'kunjungan', 'delete');
    await m.batalkanKunjungan(req.params.id, req.user.id);
    return reply.status(204).send();
  });
}

import { FastifyInstance } from 'fastify';
import { requirePermission } from '../rbac.js';
import * as m from '../modules/jadwal-dokter.js';

export async function jadwalDokterRoutes(app: FastifyInstance) {
  app.get('/', async (req: any, reply) => {
    requirePermission(req.user.role, 'jadwal_dokter', 'read');
    const { dokter_id } = req.query as any;
    return reply.send(await m.getJadwalDokter(dokter_id));
  });

  app.get('/slot', async (req: any, reply) => {
    requirePermission(req.user.role, 'jadwal_dokter', 'read');
    const { dokter_id, tanggal } = req.query as any;
    if (!dokter_id || !tanggal)
      return reply.status(422).send({ message: 'dokter_id dan tanggal wajib diisi.', code: 'VALIDATION' });
    return reply.send(await m.getSlotTersedia(dokter_id, tanggal));
  });
}

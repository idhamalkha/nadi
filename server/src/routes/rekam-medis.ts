import { FastifyInstance } from 'fastify';
import { requirePermission } from '../rbac.js';
import * as m from '../modules/rekam-medis.js';

export async function rekamMedisRoutes(app: FastifyInstance) {
  app.get('/kunjungan/:kunjunganId', async (req: any, reply) => {
    requirePermission(req.user.role, 'rekam_medis', 'read');
    return reply.send(await m.getRekamMedis(req.params.kunjunganId));
  });

  app.patch('/kunjungan/:kunjunganId', async (req: any, reply) => {
    requirePermission(req.user.role, 'rekam_medis', 'update');
    return reply.send(await m.updateRekamMedis(req.params.kunjunganId, req.body, false, req.user.id));
  });

  app.patch('/kunjungan/:kunjunganId/final', async (req: any, reply) => {
    requirePermission(req.user.role, 'rekam_medis', 'update');
    return reply.send(await m.updateRekamMedis(req.params.kunjunganId, req.body, true, req.user.id));
  });
}

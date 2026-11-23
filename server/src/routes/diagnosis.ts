import { FastifyInstance } from 'fastify';
import { requirePermission } from '../rbac.js';
import * as m from '../modules/diagnosis.js';

export async function diagnosisRoutes(app: FastifyInstance) {
  app.get('/kunjungan/:kunjunganId', async (req: any, reply) => {
    requirePermission(req.user.role, 'diagnosis', 'read');
    return reply.send(await m.getDiagnosisByKunjungan(req.params.kunjunganId, req.user.role));
  });

  // Simpan sebagai draf
  app.patch('/kunjungan/:kunjunganId', async (req: any, reply) => {
    requirePermission(req.user.role, 'diagnosis', 'update');
    return reply.send(await m.updateDiagnosis(req.params.kunjunganId, req.body, false, req.user.id));
  });

  // Final: periksa 5 syarat dan pindahkan status bila rawat inap
  app.patch('/kunjungan/:kunjunganId/final', async (req: any, reply) => {
    requirePermission(req.user.role, 'diagnosis', 'update');
    return reply.send(await m.updateDiagnosis(req.params.kunjunganId, req.body, true, req.user.id));
  });
}

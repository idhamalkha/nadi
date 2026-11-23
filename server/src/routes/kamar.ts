import { FastifyInstance } from 'fastify';
import { requirePermission } from '../rbac.js';
import * as m from '../modules/kamar.js';

export async function kamarRoutes(app: FastifyInstance) {
  app.get('/ruangan', async (req, reply) => {
    requirePermission(req.user.role, 'kamar', 'read');
    return reply.send(await m.getRuangan());
  });

  app.get('/tempat-tidur', async (req: any, reply) => {
    requirePermission(req.user.role, 'kamar', 'read');
    const { ruangan_id } = req.query as any;
    return reply.send(await m.getTempatTidurKosong(ruangan_id));
  });

  // Perawat: tetapkan kamar untuk pasien yang menunggu
  app.post('/tetapkan', async (req: any, reply) => {
    requirePermission(req.user.role, 'kamar', 'create');
    const { kunjungan_id, tempat_tidur_id } = req.body as any;
    if (!kunjungan_id || !tempat_tidur_id)
      return reply.status(422).send({ message: 'kunjungan_id dan tempat_tidur_id wajib diisi.', code: 'VALIDATION' });
    return reply.send(await m.tetapkanKamar(kunjungan_id, tempat_tidur_id, req.user.id));
  });

  // Perawat: daftar pasien aktif rawat inap
  app.get('/rawat-inap', async (req: any, reply) => {
    requirePermission(req.user.role, 'kamar', 'read');
    return reply.send(await m.getPasienDirawat());
  });

  // Perawat: pulangkan pasien rawat inap & bebaskan tempat tidur
  app.post('/pulangkan', async (req: any, reply) => {
    requirePermission(req.user.role, 'kamar', 'update');
    const { kunjungan_id } = req.body as any;
    if (!kunjungan_id)
      return reply.status(422).send({ message: 'kunjungan_id wajib diisi.', code: 'VALIDATION' });
    return reply.send(await m.pulangkanPasien(kunjungan_id, req.user.id));
  });
}

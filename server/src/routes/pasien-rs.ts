import { FastifyInstance } from 'fastify';
import { requirePermission } from '../rbac.js';
import * as m from '../modules/pasien-rs.js';

export async function pasienRsRoutes(app: FastifyInstance) {
  app.get('/', async (req, reply) => {
    requirePermission(req.user.role, 'pasien_rs', 'read');
    return reply.send(await m.getAllPasienRs());
  });

  app.get('/:id', async (req: any, reply) => {
    requirePermission(req.user.role, 'pasien_rs', 'read');
    return reply.send(await m.getPasienRsById(req.params.id));
  });

  app.post('/', async (req: any, reply) => {
    requirePermission(req.user.role, 'pasien_rs', 'create');
    return reply.status(201).send(await m.createPasienRs(req.body, req.user.id));
  });

  app.patch('/:id', async (req: any, reply) => {
    requirePermission(req.user.role, 'pasien_rs', 'update');
    return reply.send(await m.updatePasienRs(req.params.id, req.body));
  });
}

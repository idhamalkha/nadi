import { FastifyInstance } from 'fastify';
import { login } from '../auth/index.js';
import { revokeToken } from '../auth/index.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/login', async (request, reply) => {
    const { username, password } = request.body as any;
    if (!username || !password) {
      return reply.status(422).send({ message: 'Username dan password wajib diisi.', code: 'VALIDATION' });
    }
    const result = await login({ username, password });
    return reply.send(result);
  });

  app.post('/logout', async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) revokeToken(authHeader.substring(7));
    return reply.status(204).send();
  });
}

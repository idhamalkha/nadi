import { buildApp } from '../server/src/app.js';
import { assertRequiredConfig } from '../server/src/config.js';

export default async (req: any, res: any) => {
  assertRequiredConfig();
  const app = buildApp();
  await app.ready();
  app.server.emit('request', req, res);
};


import Fastify, {type FastifyError} from 'fastify';

import type {CustomerRef} from './card.ts';
import type {Db} from './db.ts';
import {ApiError} from './errors.ts';
import {customerRoutes} from './routes/customer.ts';
import {panelRoutes, type StaffRef} from './routes/panel.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** the customer of the app whose token came with the request (/app) */
    customer: CustomerRef;
    /** the logged-in person of the business panel (/panel) */
    staff: StaffRef;
  }
}

export function buildApp({db, logger = false}: {db: Db; logger?: boolean}) {
  // no type coercion: "nie" is not a boolean, "8" is not a number
  const app = Fastify({logger, ajv: {customOptions: {coerceTypes: false}}});
  app.decorateRequest('customer', null as unknown as CustomerRef);
  app.decorateRequest('staff', null as unknown as StaffRef);

  app.setErrorHandler((err: FastifyError | ApiError, req, reply) => {
    if (err instanceof ApiError) {
      return reply.code(err.status).send({error: err.code});
    }
    if (err.statusCode && err.statusCode < 500) {
      return reply.code(err.statusCode).send({error: 'invalid-request', message: err.message});
    }
    req.log.error(err);
    return reply.code(500).send({error: 'internal'});
  });
  app.setNotFoundHandler((req, reply) => reply.code(404).send({error: 'not-found'}));

  app.get('/health', async () => ({ok: true}));
  app.register(customerRoutes, {prefix: '/app', db});
  app.register(panelRoutes, {prefix: '/panel', db});
  return app;
}

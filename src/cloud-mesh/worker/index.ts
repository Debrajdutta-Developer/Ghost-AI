import { controlPlaneApp } from './app';

/**
 * Cloudflare Workers module entrypoint.
 * Keep credentials in Worker secret bindings and database access in Hyperdrive.
 */
export default {
  fetch(request: Request, env: Parameters<typeof controlPlaneApp.fetch>[1], executionContext: ExecutionContext) {
    return controlPlaneApp.fetch(request, env, executionContext);
  },
};

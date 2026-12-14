import { controlPlaneApp } from './app';

/**
 * Cloudflare Workers module entrypoint.
 * Keep credentials in Worker secret bindings and database access in Hyperdrive.
 */
export default {
  fetch(
    request: Parameters<typeof controlPlaneApp.fetch>[0],
    env: Parameters<typeof controlPlaneApp.fetch>[1],
    executionContext?: Parameters<typeof controlPlaneApp.fetch>[2],
  ) {
    return controlPlaneApp.fetch(request, env, executionContext);
  },
};

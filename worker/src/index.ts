/** The Last Light API on Cloudflare Workers: wires the runtime's bindings into the router. */
import { CAMS } from '../../src/cams/catalog';
import { syncCatalogue } from './catalogue';
import { parseOrigins } from './http';
import { checkLiveness } from './liveness/check';
import { route } from './router';
import { youtubePages } from './youtube/source';

export default {
  async fetch(request, env) {
    return route(request, {
      db: env.DB,
      catalogue: CAMS,
      cors: { origins: parseOrigins(env.ALLOWED_ORIGINS) },
      now: Date.now,
    });
  },

  async scheduled(_controller, env) {
    await syncCatalogue(env.DB, CAMS);
    const summary = await checkLiveness(env.DB, youtubePages(), Date.now());
    console.log('liveness', JSON.stringify(summary));
  },
} satisfies ExportedHandler<Env>;

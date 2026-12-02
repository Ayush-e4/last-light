/** The Last Light API on Cloudflare Workers: wires the runtime's bindings into the router. */
import { CAMS } from '../../src/cams/catalog';
export { AudienceRoom } from './audience/room';
import { syncCatalogue } from './catalogue';
import { parseOrigins } from './http';
import { checkLiveness } from './liveness/check';
import { route } from './router';
import { refreshSkies } from './sky/refresh';
import { youtubePages } from './youtube/source';

export default {
  async fetch(request, env) {
    return route(request, {
      db: env.DB,
      catalogue: CAMS,
      cors: { origins: parseOrigins(env.ALLOWED_ORIGINS) },
      now: Date.now,
      // One room for everyone for now; shard by cam if it ever gets crowded.
      audience: (upgrade) => env.AUDIENCE.getByName('everyone').fetch(upgrade),
    });
  },

  async scheduled(_controller, env) {
    await syncCatalogue(env.DB, CAMS);
    if (env.OUTBOUND === 'off') return;
    const now = Date.now();
    // The two jobs are independent: one failing mustn't stop the other.
    const [liveness, skies] = await Promise.allSettled([
      checkLiveness(env.DB, youtubePages(), now),
      refreshSkies(env.DB, now),
    ]);
    console.log(
      'liveness',
      liveness.status === 'fulfilled' ? JSON.stringify(liveness.value) : liveness.reason,
    );
    console.log('skies', skies.status === 'fulfilled' ? skies.value : skies.reason);
  },
} satisfies ExportedHandler<Env>;

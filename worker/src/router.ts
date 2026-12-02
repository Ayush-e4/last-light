/**
 * The API's routes, independent of the Workers runtime so they can be tested anywhere:
 *   GET /api/health  liveness probe
 *   GET /api/cams    each cam's current video, live status and sunset sky
 *   GET /api/live    WebSocket: how many people are watching, in all and per cam
 */
import type { Cam } from '../../src/cams/catalog';
import { listCamStates } from './cams';
import { syncCatalogue } from './catalogue';
import type { Database } from './database';
import { json, preflight, type Cors } from './http';

export interface Deps {
  db: Database;
  catalogue: readonly Cam[];
  cors: Cors;
  now(): number;
  /** Hands a WebSocket upgrade to the audience room. */
  audience(request: Request): Promise<Response>;
}

/** Browsers and the edge may reuse a cams answer for a minute, and serve it stale for five. */
const CAMS_CACHE = 'public, max-age=60, stale-while-revalidate=300';

export async function route(request: Request, deps: Deps): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method === 'OPTIONS') return preflight(request, deps.cors);
  if (request.method !== 'GET') {
    return json(request, deps.cors, { error: 'method not allowed' }, { status: 405 });
  }

  try {
    switch (pathname) {
      case '/api/health':
        return json(request, deps.cors, { ok: true });
      case '/api/live': {
        if (request.headers.get('Upgrade') !== 'websocket') {
          return json(request, deps.cors, { error: 'expected a WebSocket' }, { status: 426 });
        }
        // Browsers always send Origin on WebSocket upgrades; only the site may connect.
        const origin = request.headers.get('Origin');
        if (!origin || !deps.cors.origins.has(origin)) {
          return json(request, deps.cors, { error: 'origin not allowed' }, { status: 403 });
        }
        return await deps.audience(request);
      }
      case '/api/cams': {
        await syncCatalogue(deps.db, deps.catalogue);
        const cams = await listCamStates(deps.db);
        return json(request, deps.cors, { generatedAt: deps.now(), cams }, { cache: CAMS_CACHE });
      }
      default:
        return json(request, deps.cors, { error: 'not found' }, { status: 404 });
    }
  } catch (error) {
    console.error('API error', pathname, error);
    return json(request, deps.cors, { error: 'internal error' }, { status: 500 });
  }
}

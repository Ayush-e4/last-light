/**
 * The API's routes, independent of the Workers runtime so they can be tested anywhere:
 *   GET /api/health  liveness probe
 *   GET /api/cams    each cam's current video and live status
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

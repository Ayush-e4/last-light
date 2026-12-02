/** JSON responses and CORS for the API. */

export interface Cors {
  /** Origins allowed to call the API from a browser. */
  origins: ReadonlySet<string>;
}

export function parseOrigins(list: string): Set<string> {
  return new Set(
    list
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

function corsHeaders(request: Request, cors: Cors): Record<string, string> {
  const origin = request.headers.get('Origin');
  if (!origin || !cors.origins.has(origin)) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function json(
  request: Request,
  cors: Cors,
  body: unknown,
  init: { status?: number; cache?: string } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': init.cache ?? 'no-store',
      ...corsHeaders(request, cors),
    },
  });
}

export function preflight(request: Request, cors: Cors): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request, cors) });
}

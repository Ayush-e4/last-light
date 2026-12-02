/**
 * The audience room: one Durable Object holding every viewer's WebSocket. It hibernates between
 * messages (so an idle room costs nothing) and broadcasts the counts at most once a second.
 */
import { DurableObject } from 'cloudflare:workers';
import { CAMS } from '../../../src/cams/catalog';
import { parseWatch, tally, type Viewer } from './tally';

const KNOWN = new Set(CAMS.map((cam) => cam.id));
/** How long to gather changes before telling everyone. */
const BROADCAST_DELAY = 1000;

export class AudienceRoom extends DurableObject<Env> {
  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket', { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ cam: null } satisfies Viewer);
    // The newcomer hears the counts at once; everyone else with the next broadcast.
    server.send(JSON.stringify(this.counts()));
    await this.scheduleBroadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const cam = parseWatch(message, KNOWN);
    if (cam === undefined) return;
    const viewer = ws.deserializeAttachment() as Viewer | null;
    if (viewer?.cam === cam) return;
    ws.serializeAttachment({ cam } satisfies Viewer);
    await this.scheduleBroadcast();
  }

  override async webSocketClose(): Promise<void> {
    await this.scheduleBroadcast();
  }

  override async webSocketError(): Promise<void> {
    await this.scheduleBroadcast();
  }

  override async alarm(): Promise<void> {
    const message = JSON.stringify(this.counts());
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(message);
      } catch {
        // A socket closing as we speak; the next broadcast won't count it.
      }
    }
  }

  private counts() {
    return tally(
      this.ctx
        .getWebSockets()
        .filter((ws) => ws.readyState === WebSocket.OPEN)
        .map((ws) => ws.deserializeAttachment() as Viewer | null),
    );
  }

  private async scheduleBroadcast(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) {
      await this.ctx.storage.setAlarm(Date.now() + BROADCAST_DELAY);
    }
  }
}

/**
 * A WebSocket to the audience room that stays connected: it re-sends what we're watching after
 * every reconnect and backs off (with jitter, so a server restart isn't met by everyone at once)
 * when the connection drops.
 */
import { parseAudience, watchMessage, type AudienceMessage } from './protocol';

const FIRST_RETRY = 1000;
const LONGEST_RETRY = 30_000;

/** How long to wait before reconnect attempt [attempt] (0-based); [random] is in [0, 1). */
export function retryDelay(attempt: number, random: number): number {
  const ceiling = Math.min(LONGEST_RETRY, FIRST_RETRY * 2 ** attempt);
  return ceiling / 2 + (ceiling / 2) * random;
}

/** The audience room's address for the API at [base] (http becomes ws, https wss). */
export function audienceUrl(base: string): string {
  return `${base.replace(/^http/, 'ws')}/api/live`;
}

export interface SocketDeps {
  connect(url: string): WebSocket;
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
  random(): number;
}

const browserDeps: SocketDeps = {
  connect: (url) => new WebSocket(url),
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => window.clearTimeout(id),
  random: Math.random,
};

export class AudienceSocket {
  private socket: WebSocket | null = null;
  private cam: string | null = null;
  private attempt = 0;
  private retry = 0;
  private running = false;

  constructor(
    private readonly url: string,
    private readonly onCounts: (message: AudienceMessage) => void,
    private readonly deps: SocketDeps = browserDeps,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.open();
  }

  stop(): void {
    this.running = false;
    this.deps.clearTimeout(this.retry);
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }

  /** Says which cam we're watching now (null for none), now and after any reconnect. */
  watch(cam: string | null): void {
    this.cam = cam;
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(watchMessage(cam));
  }

  private open(): void {
    let socket: WebSocket;
    try {
      socket = this.deps.connect(this.url);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.attempt = 0;
      socket.send(watchMessage(this.cam));
    };
    socket.onmessage = (event: MessageEvent) => {
      const message = parseAudience(event.data);
      if (message) this.onCounts(message);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.scheduleRetry();
    };
  }

  private scheduleRetry(): void {
    if (!this.running) return;
    const delay = retryDelay(this.attempt++, this.deps.random());
    this.retry = this.deps.setTimeout(() => {
      if (this.running) this.open();
    }, delay);
  }
}

import { describe, expect, it } from 'vitest';
import { AudienceSocket, audienceUrl, retryDelay, type SocketDeps } from './socket';

class FakeSocket {
  readyState: number = WebSocket.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = WebSocket.CLOSED;
  }
  open() {
    this.readyState = WebSocket.OPEN;
    this.onopen?.();
  }
  drop() {
    this.readyState = WebSocket.CLOSED;
    this.onclose?.();
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const timers: { ms: number; callback: () => void }[] = [];
  const deps: SocketDeps = {
    connect: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
    setTimeout: (callback, ms) => timers.push({ ms, callback }),
    clearTimeout: () => {},
    random: () => 0.5,
  };
  const heard: unknown[] = [];
  const room = new AudienceSocket('ws://api.test/api/live', (message) => heard.push(message), deps);
  return { room, sockets, timers, heard };
}

describe('retryDelay', () => {
  it('doubles from a second up to half a minute, with jitter in the top half', () => {
    expect(retryDelay(0, 0)).toBe(500);
    expect(retryDelay(0, 0.999)).toBeCloseTo(1000, -1);
    expect(retryDelay(3, 0)).toBe(4000);
    expect(retryDelay(20, 0.999)).toBeLessThanOrEqual(30_000);
  });
});

describe('audienceUrl', () => {
  it('switches the scheme to WebSockets', () => {
    expect(audienceUrl('http://127.0.0.1:8787')).toBe('ws://127.0.0.1:8787/api/live');
    expect(audienceUrl('https://api.example')).toBe('wss://api.example/api/live');
  });
});

describe('AudienceSocket', () => {
  it('says what it is watching on connect and whenever that changes', () => {
    const { room, sockets } = setup();
    room.watch('santa-monica');
    room.start();
    sockets[0]?.open();
    room.watch('cafe-del-mar');
    expect(sockets[0]?.sent.map((m) => JSON.parse(m).cam)).toEqual([
      'santa-monica',
      'cafe-del-mar',
    ]);
  });

  it('passes on audience counts and ignores anything else', () => {
    const { room, sockets, heard } = setup();
    room.start();
    sockets[0]?.open();
    sockets[0]?.onmessage?.({ data: JSON.stringify({ type: 'audience', total: 2, cams: {} }) });
    sockets[0]?.onmessage?.({ data: 'garbage' });
    expect(heard).toEqual([{ type: 'audience', total: 2, cams: {} }]);
  });

  it('reconnects after a drop, backing off, and re-sends the cam', () => {
    const { room, sockets, timers } = setup();
    room.watch('santa-monica');
    room.start();
    sockets[0]?.drop();
    expect(timers.at(-1)?.ms).toBe(750);
    timers.at(-1)?.callback();
    sockets[1]?.drop();
    expect(timers.at(-1)?.ms).toBe(1500);
    timers.at(-1)?.callback();
    sockets[2]?.open();
    expect(sockets[2]?.sent.map((m) => JSON.parse(m).cam)).toEqual(['santa-monica']);
    // A good connection resets the backoff.
    sockets[2]?.drop();
    expect(timers.at(-1)?.ms).toBe(750);
  });

  it('stays down once stopped', () => {
    const { room, sockets, timers } = setup();
    room.start();
    room.stop();
    sockets[0]?.drop();
    expect(timers).toEqual([]);
  });
});

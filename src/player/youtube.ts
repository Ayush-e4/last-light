/**
 * The YouTube IFrame Player API, loaded once and only when a player is needed, so it never
 * competes with the first paint. Only the parts we use are typed.
 */

export const PlayerState = {
  Unstarted: -1,
  Ended: 0,
  Playing: 1,
  Paused: 2,
  Buffering: 3,
  Cued: 5,
} as const;

export interface YouTubePlayer {
  loadVideoById(id: string): void;
  stopVideo(): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  destroy(): void;
}

export interface PlayerEvents {
  onReady?(event: { target: YouTubePlayer }): void;
  onStateChange?(event: { target: YouTubePlayer; data: number }): void;
  /** 2 bad id, 5 can't play here, 100 gone or private, 101 and 150 embedding not allowed. */
  onError?(event: { target: YouTubePlayer; data: number }): void;
}

export interface PlayerOptions {
  host?: string;
  videoId?: string;
  width?: string | number;
  height?: string | number;
  playerVars?: Record<string, string | number>;
  events?: PlayerEvents;
}

export interface YouTubeApi {
  Player: new (element: HTMLElement, options: PlayerOptions) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const API_URL = 'https://www.youtube.com/iframe_api';
/** The privacy-enhanced host: no cookies until someone actually plays a video. */
export const PLAYER_HOST = 'https://www.youtube-nocookie.com';

let loading: Promise<YouTubeApi> | null = null;

/** The IFrame API, loading its script the first time it's asked for. */
export function loadYouTube(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  loading ??= new Promise<YouTubeApi>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error('The YouTube player API loaded without a Player'));
    };
    const script = document.createElement('script');
    script.src = API_URL;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error('Couldn’t load the YouTube player'));
    };
    document.head.append(script);
  });
  return loading;
}

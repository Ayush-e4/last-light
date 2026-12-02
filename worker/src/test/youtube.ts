/** Small stand-ins for YouTube pages, shaped like the real ones where the parsers look. */

export function watchPage(player: {
  status?: string;
  title?: string;
  live?: boolean;
  embeddable?: boolean;
}): string {
  const json = JSON.stringify({
    playabilityStatus: {
      status: player.status ?? 'OK',
      playableInEmbed: player.embeddable ?? true,
    },
    videoDetails: { title: player.title ?? 'A cam', isLiveContent: true },
    microformat: {
      playerMicroformatRenderer: { liveBroadcastDetails: { isLiveNow: player.live ?? true } },
    },
  });
  // Real pages carry the JSON inline, followed by more script on the same line.
  return `<html><script>var ytInitialPlayerResponse = ${json};var meta = document.createElement('meta');</script></html>`;
}

export function streamsPage(streams: { video: string; title: string; live: boolean }[]): string {
  const items = streams.map((stream) => ({
    richItemRenderer: {
      content: {
        lockupViewModel: {
          contentId: stream.video,
          contentImage: {
            thumbnailViewModel: {
              overlays: [
                {
                  thumbnailBottomOverlayViewModel: {
                    badges: [
                      {
                        thumbnailBadgeViewModel: {
                          text: stream.live ? 'LIVE' : '2:01:13',
                          badgeStyle: stream.live
                            ? 'THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE'
                            : 'THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT',
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          metadata: { lockupMetadataViewModel: { title: { content: stream.title } } },
        },
      },
    },
  }));
  const json = JSON.stringify({ contents: { tabs: [{ content: { items } }] } });
  return `<html><script>var ytInitialData = ${json};</script></html>`;
}

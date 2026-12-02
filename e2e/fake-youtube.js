// A stand-in for the YouTube IFrame Player API, served in place of the real one in e2e tests.
// Each player becomes a <div data-fake-video="id">. Videos start "playing" shortly after
// loading, unless window.fakeYouTube.failFirst is set, in which case the first one errors.
(() => {
  const control = (window.fakeYouTube ??= { failFirst: false, requested: [], unmuted: 0 });
  const start = (player, id) => {
    control.requested.push(id);
    player.element.dataset.fakeVideo = id;
    const fail = control.failFirst && control.requested.length === 1;
    setTimeout(() => {
      if (fail) player.events.onError?.({ target: player, data: 150 });
      else player.events.onStateChange?.({ target: player, data: 1 });
    }, 50);
  };
  class Player {
    constructor(target, options) {
      this.events = options.events ?? {};
      this.element = document.createElement('div');
      this.element.className = 'fake-youtube';
      target.replaceWith(this.element);
      start(this, options.videoId);
    }
    loadVideoById(id) {
      start(this, id);
    }
    stopVideo() {
      delete this.element.dataset.fakeVideo;
    }
    mute() {}
    unMute() {
      control.unmuted++;
    }
    isMuted() {
      return true;
    }
    destroy() {
      this.element.remove();
    }
  }
  window.YT = { Player };
  window.onYouTubeIframeAPIReady?.();
})();

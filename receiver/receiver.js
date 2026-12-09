/* Velum receiver: a waiting screen, a screen for songs, and the standard player for videos. */
(() => {
  "use strict";

  const body = document.body;
  const $ = (id) => document.getElementById(id);
  const SONG = 3; // Cast "music track" metadata
  /** After this long without sound between songs, back to the waiting screen. */
  const BETWEEN_SONGS_MS = 25000;
  const params = new URLSearchParams(location.search);

  const setView = (view) => (body.dataset.view = view);

  const clock = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rest = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
  };

  const song = (info = {}) => {
    $("title").textContent = info.title || "";
    $("artist").textContent = info.artist || "";
    $("album").textContent = info.albumName || "";
    const cover = (info.images && info.images[0] && info.images[0].url) || "";
    const img = $("cover");
    // A cover that cannot be loaded leaves the placeholder, and no backdrop.
    img.onerror = () => {
      img.removeAttribute("src");
      $("backdrop").classList.remove("has-cover");
    };
    if (cover) img.src = cover;
    else img.removeAttribute("src");
    const backdrop = $("backdrop");
    backdrop.classList.remove("has-cover");
    // Drawn small and dimmed, once the cover is there.
    img.onload = () => {
      const g = backdrop.getContext("2d");
      g.drawImage(img, 0, 0, backdrop.width, backdrop.height);
      g.fillStyle = "rgba(12, 12, 18, 0.55)";
      g.fillRect(0, 0, backdrop.width, backdrop.height);
      backdrop.classList.add("has-cover");
    };
    $("fill").style.width = "0";
    $("position").textContent = "0:00";
    $("duration").textContent = "0:00";
    setView("music");
  };

  const progress = (position, duration, state) => {
    $("position").textContent = clock(position);
    $("duration").textContent = clock(duration);
    $("fill").style.width = duration > 0 ? `${Math.min(100, (position / duration) * 100)}%` : "0";
    $("state").textContent = state === "PAUSED" ? "Pausado" : state === "BUFFERING" ? "Carregando…" : "";
  };

  // A page opened in a browser, to look at each screen: ?view=idle|music|video
  if (params.has("view") || !window.cast) {
    const view = params.get("view") || "idle";
    if (view === "music") {
      song({
        title: params.get("title") || "Peaches (Feat. Daniel Caesar & Giveon)",
        artist: params.get("artist") || "Justin Bieber",
        albumName: params.get("album") || "Justice: The Complete Edition",
        images: params.get("cover") ? [{ url: params.get("cover") }] : [],
      });
      progress(97, 198, params.get("paused") ? "PAUSED" : "PLAYING");
    } else setView(view);
    return;
  }

  const context = cast.framework.CastReceiverContext.getInstance();
  const player = context.getPlayerManager();
  const { MessageType } = cast.framework.messages;

  let current = null; // "song" | "video" | null
  let idleTimer = 0;
  const showIdle = () => {
    current = null;
    setView("idle");
  };
  const keepForNextSong = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimer = 0;
      showIdle();
    }, BETWEEN_SONGS_MS);
  };

  // What is about to play decides which screen is shown.
  player.setMessageInterceptor(MessageType.LOAD, (request) => {
    clearTimeout(idleTimer);
    idleTimer = 0;
    const info = request.media && request.media.metadata;
    if (info && info.metadataType === SONG) {
      current = "song";
      song(info);
    } else {
      current = "video";
      setView("video");
    }
    return request;
  });

  // Checked on a timer: the state is read, not subscribed to, so that a name
  // the framework does not know cannot stop the receiver from starting.
  setInterval(() => {
    if (current !== "song") return;
    const state = player.getPlayerState();
    progress(player.getCurrentTimeSec(), player.getDurationSec(), state);
    // Between two songs the sender loads the next one within a moment.
    if (state === cast.framework.messages.PlayerState.IDLE) {
      if (!idleTimer) keepForNextSong();
    } else if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = 0;
    }
  }, 500);

  // Nobody is connected any more: leave the screen.
  context.addEventListener(cast.framework.system.EventType.SENDER_DISCONNECTED, () => {
    if (context.getSenders().length === 0) setTimeout(() => context.stop(), 3000);
  });

  const options = new cast.framework.CastReceiverOptions();
  // The waiting screen is a screen like any other: it stays while connected.
  options.maxInactivity = 3600;
  options.disableIdleTimeout = true;
  context.start(options);
})();

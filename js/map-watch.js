import { esc, safeStorageSet, warnCatch } from './utils.js';
import { CLOUD, LIVE_TAB_ID, toast } from './state.js';
import { mapPref } from './map-chat.js';
import { icon } from './icons.js';

function volIconHtml(muted, vol, cls = 'w-3.5 h-3.5') {
  const name = (muted || Number(vol) <= 0) ? 'volumeMute' : (Number(vol) < 45 ? 'volumeLow' : 'volumeOn');
  return icon(name, cls);
}

const WATCH_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const QUALITY_OPTS = [
  { id: 'default', label: 'Automatisch' },
  { id: 'hd1080', label: '1080p HD' },
  { id: 'hd720', label: '720p HD' },
  { id: 'large', label: '480p' },
  { id: 'medium', label: '360p' }
];

let ctx = null;
let rootEl = null;
let winEl = null;
let miniEl = null;
let ytPlayer = null;
let ytApiPromise = null;
let ytReady = false;
let loadedVideoId = '';
let applyingRemoteUntil = 0;
let autoplayCheckTimer = 0;
let uiTickTimer = 0;
let pollTimer = 0;
let pingTimer = 0;
let endedFallbackTimer = 0;
let lastMetaSentKey = '';
let scrubbing = false;
let scrubValue = 0;
let dragState = null;
let resizeState = null;

const WATCH_IDLE_WINDOW_MS = 2 * 60 * 60 * 1000;
const WATCH_MAX_CONTINUOUS_MS = 3 * 60 * 60 * 1000;
let armRemoveTimer = 0;
let lastAutoCheckMs = 0;
let lastDriftSeekAt = 0;
let lastServerSyncAt = 0;
let ytDestroying = false;

const W = {
  inited: false,
  loaded: false,
  joined: false,
  ytConsent: false,
  winOpen: false,
  winTab: 'player', // 'player' | 'queue' | 'history' | 'perms'
  winMax: false,
  settingsOpen: false,
  autoplayBlocked: false,
  canControl: false,
  isGm: false,
  serverOffsetMs: 0,
  localVol: 70,
  localMuted: false,
  localCc: false,
  localQuality: 'default',
  editQueueId: '',
  editHistoryId: '',
  addQueueOpen: false,
  addHistoryOpen: false,
  armClearQueue: false,
  armClearHistory: false,
  armRemoveTrack: false,
  winPos: null, // { x, y }
  winSize: null, // { w, h }
  state: {
    rev: 0,
    updatedAtMs: 0,
    current: null,
    playing: false,
    baseTimeSec: 0,
    anchorServerMs: 0,
    playSessionStartMs: 0,
    autoPausedReason: '',
    latestWinAt: 0,
    playbackRate: 1,
    repeatMode: 'off',
    autoplayQueue: true,
    allowedUsers: [],
    allowAllPlayers: false,
    queue: [],
    history: [],
    listeners: []
  }
};

export function hasYoutubeConsent() {
  return Boolean(W.ytConsent);
}

export async function grantYoutubeConsent() {
  if (W.ytConsent) return true;
  W.ytConsent = true;
  renderWatchChrome();
  notifySide();
  if (W.joined) {
    await ensureYtPlayer();
    syncPlayerToState({ forceSeek: true });
    renderWatchChrome();
  }
  return true;
}

export function revokeYoutubeConsent() {
  W.ytConsent = false;
  destroyYtPlayer();
  renderWatchChrome();
  notifySide();
}

const low = (v) => String(v || '').trim().toLowerCase();
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export function parseYoutubeInput(raw) {
  const input = String(raw || '').trim();
  if (!input) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return { videoId: input, startSec: 0, url: `https://www.youtube.com/watch?v=${input}` };
  }
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }
  const host = low(u.hostname).replace(/^www\./, '');
  let videoId = '';
  if (host === 'youtu.be') {
    videoId = (u.pathname.split('/').filter(Boolean)[0] || '').trim();
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    const segs = u.pathname.split('/').filter(Boolean);
    if (segs[0] === 'watch') videoId = String(u.searchParams.get('v') || '').trim();
    else if (['embed', 'shorts', 'live', 'v'].includes(segs[0])) videoId = String(segs[1] || '').trim();
    else if (u.searchParams.get('v')) videoId = String(u.searchParams.get('v') || '').trim();
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  const rawT = String(u.searchParams.get('t') || u.searchParams.get('start') || '').trim().toLowerCase();
  let startSec = 0;
  if (/^\d+$/.test(rawT)) startSec = clamp(Number(rawT), 0, 86400);
  else {
    const m = rawT.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    if (m) startSec = clamp((Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0), 0, 86400);
  }
  return { videoId, startSec, url: `https://www.youtube.com/watch?v=${videoId}` };
}

function ytThumb(videoId) {
  if (!W.ytConsent) return '';
  return videoId ? `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg` : '';
}

function renderThumbHtml(videoId, cls = 'wt-thumb') {
  const src = ytThumb(videoId);
  if (src) return `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy">`;
  return `<span class="${cls} wt-thumb-ph" aria-hidden="true" title="Vorschaubild nach YouTube-Freigabe sichtbar">${icon('tv', 'w-4 h-4')}</span>`;
}

function fmtSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

function fmtTimeStamp(ms) {
  const n = Number(ms) || 0;
  if (!n) return '';
  try {
    const d = new Date(n);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay
      ? d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function loadLocalPrefs() {
  const volRaw = mapPref('watch_vol');
  if (volRaw !== null && Number.isFinite(Number(volRaw))) W.localVol = clamp(Math.round(Number(volRaw)), 0, 100);
  W.localMuted = mapPref('watch_muted') === '1';
  W.localCc = mapPref('watch_cc') === '1';
  const q = mapPref('watch_quality');
  if (QUALITY_OPTS.some((x) => x.id === q)) W.localQuality = q;
  try {
    const pos = JSON.parse(mapPref('watch_winpos') || 'null');
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) W.winPos = { x: pos.x, y: pos.y };
  } catch {}
  try {
    const sz = JSON.parse(mapPref('watch_winsize') || 'null');
    if (sz && Number.isFinite(sz.w) && Number.isFinite(sz.h)) W.winSize = { w: sz.w, h: sz.h };
  } catch {}
}

function saveVolPrefs() {
  mapPref('watch_vol', String(W.localVol));
  mapPref('watch_muted', W.localMuted ? '1' : '0');
}

function saveWinGeom() {
  try {
    if (W.winPos) mapPref('watch_winpos', JSON.stringify(W.winPos));
    if (W.winSize) mapPref('watch_winsize', JSON.stringify(W.winSize));
  } catch (e) { warnCatch('Watch-Fenstergeometrie', e); }
}

function serverNow() {
  return Date.now() + W.serverOffsetMs;
}

function expectedTimeSec() {
  const st = W.state;
  if (!st.current) return 0;
  const base = Math.max(0, Number(st.baseTimeSec) || 0);
  if (!st.playing) return base;
  const anchor = Number(st.anchorServerMs) || serverNow();
  const rate = Number(st.playbackRate) || 1;
  const elapsed = Math.max(0, (serverNow() - anchor) / 1000) * rate;
  const pos = base + elapsed;
  const dur = Number(st.current.duration) || 0;
  return dur > 0 ? clamp(pos, 0, dur) : pos;
}

function computeLocalCanControl() {
  if (ctx?.canControl?.()) return true;
  if (W.state.allowAllPlayers) return true;
  const me = low(ctx?.getCurrentUser?.() || CLOUD.currentUser || '');
  return Boolean(me && Array.isArray(W.state.allowedUsers) && W.state.allowedUsers.includes(me));
}

function notifySide() {
  ctx?.onSideDirty?.();
}

function ensureYouTubeApi() {
  if (!W.ytConsent) return Promise.reject(new Error('YouTube-Inhalte wurden noch nicht freigegeben.'));
  if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    const timeout = setTimeout(() => reject(new Error('YouTube-API Zeitüberschreitung')), 15000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      try { if (typeof prev === 'function') prev(); } catch {}
      resolve(window.YT);
    };
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => { clearTimeout(timeout); reject(new Error('YouTube-API konnte nicht geladen werden')); };
      document.head.appendChild(s);
    }
  }).catch((err) => {
    ytApiPromise = null;
    throw err;
  });
  return ytApiPromise;
}

function applyLocalAudioToPlayer() {
  if (!ytPlayer || !ytReady) return;
  try {
    ytPlayer.setVolume(clamp(W.localVol, 0, 100));
    if (W.localMuted || W.localVol <= 0) ytPlayer.mute();
    else ytPlayer.unMute();
  } catch {}
}

function applyLocalQualityAndCaptions() {
  if (!ytPlayer || !ytReady) return;
  try {
    if (W.localQuality && W.localQuality !== 'default' && typeof ytPlayer.setPlaybackQuality === 'function') {
      ytPlayer.setPlaybackQuality(W.localQuality);
    }
  } catch {}
  try {
    if (W.localCc) {
      ytPlayer.loadModule?.('captions');
      ytPlayer.setOption?.('captions', 'reload', true);
    } else {
      ytPlayer.unloadModule?.('captions');
    }
  } catch {}
}

function destroyYtPlayer() {
  clearTimeout(autoplayCheckTimer);
  clearTimeout(endedFallbackTimer);
  ytDestroying = true;
  ytReady = false;
  loadedVideoId = '';
  W.autoplayBlocked = false;
  if (ytPlayer) {
    try { ytPlayer.stopVideo?.(); } catch {}
    try { ytPlayer.destroy?.(); } catch {}
    ytPlayer = null;
  }
  const host = rootEl?.querySelector('#wtPlayerHost');
  if (host) host.innerHTML = '';
  ytDestroying = false;
}

async function ensureYtPlayer() {
  if (!W.joined || !W.ytConsent) return null;
  if (ytPlayer && ytReady) return ytPlayer;
  ensureRoot();
  const host = rootEl?.querySelector('#wtPlayerHost');
  if (!host) return null;
  try {
    const YT = await ensureYouTubeApi();
    if (!W.joined) return null;
    if (ytPlayer) return ytPlayer;
    host.innerHTML = '<div id="wtYtTarget"></div>';
    const target = host.querySelector('#wtYtTarget');
    const origin = /^https?:$/i.test(window.location.protocol) ? window.location.origin : undefined;
    const playerVars = {
      autoplay: 0,
      controls: 0,
      disablekb: 1,
      enablejsapi: 1,
      fs: 0,
      iv_load_policy: 3,
      modestbranding: 1,
      playsinline: 1,
      rel: 0,
      cc_load_policy: W.localCc ? 1 : 0
    };
    if (origin) playerVars.origin = origin;
    ytPlayer = new YT.Player(target, {
      host: 'https://www.youtube-nocookie.com',
      width: '100%',
      height: '100%',
      playerVars,
      events: {
        onReady: () => {
          ytReady = true;
          applyLocalAudioToPlayer();
          applyLocalQualityAndCaptions();
          syncPlayerToState({ forceSeek: true });
          renderWatchChrome();
        },
        onStateChange: (ev) => handleYtStateChange(ev),
        onError: (ev) => handleYtError(ev)
      }
    });
    return ytPlayer;
  } catch (err) {
    warnCatch('YouTube-Player laden', err);
    toast('YouTube-Player konnte nicht geladen werden.');
    return null;
  }
}

function handleYtError(ev) {
  const code = Number(ev?.data);
  let msg = 'YouTube-Video konnte nicht abgespielt werden.';
  if (code === 101 || code === 150) msg = 'Dieses YouTube-Video erlaubt keine Einbettung durch den Kanalbetreiber.';
  else if (code === 100) msg = 'Dieses YouTube-Video wurde nicht gefunden oder ist privat.';
  else if (code === 2) msg = 'Ungültige YouTube-Video-ID.';
  toast(msg);
}

function handleYtStateChange(ev) {
  if (ytDestroying || !W.joined || !ytPlayer || !ytReady) return;
  const code = Number(ev?.data);
  const YTState = window.YT?.PlayerState || { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
  if (code === YTState.PLAYING) {
    W.autoplayBlocked = false;
    applyLocalAudioToPlayer();
    applyLocalQualityAndCaptions();
    reportVideoMetaIfNeeded();
    renderUnlockOverlay();
    renderMini();
  }
  if (code === YTState.ENDED) {
    handleLocalTrackEnded();
    return;
  }
  if (Date.now() < applyingRemoteUntil) return;
  // WICHTIG (Crash-/Rejoin-Schutz): Passive iFrame-Zustandswechsel (z.B. Browser-Autoplay-Sperre
  // nach Rejoin, Buffering, Tab-Wechsel oder Audio-Interrupt) dürfen NIEMALS den laufenden Raum-Stream
  // für andere pausieren oder stoppen. Raum-Steuerung erfolgt ausschließlich über die expliziten Bedienelemente.
  if (W.state.current) {
    if ((code === YTState.PAUSED || code === YTState.CUED) && W.state.playing) {
      W.autoplayBlocked = true;
      renderUnlockOverlay();
      renderMini();
    } else if (code === YTState.PLAYING && !W.state.playing) {
      applyingRemoteUntil = Date.now() + 900;
      try { ytPlayer.pauseVideo?.(); } catch {}
    }
  }
}

function safeCurrentTime() {
  try {
    const t = ytPlayer?.getCurrentTime?.();
    if (Number.isFinite(t) && t >= 0) return t;
  } catch {}
  return expectedTimeSec();
}

function safeDuration() {
  try {
    const d = ytPlayer?.getDuration?.();
    if (Number.isFinite(d) && d > 0) return d;
  } catch {}
  return Number(W.state.current?.duration) || 0;
}

function reportVideoMetaIfNeeded() {
  if (!W.canControl || !W.state.current || !ytPlayer || !ytReady) return;
  const vid = W.state.current.videoId;
  const dur = Math.round(safeDuration());
  let title = '';
  try { title = String(ytPlayer.getVideoData?.()?.title || '').trim(); } catch {}
  const needsDur = dur > 0 && dur !== Number(W.state.current.duration || 0);
  const needsTitle = Boolean(title && /^YouTube \([A-Za-z0-9_-]{11}\)$/.test(String(W.state.current.title || '')));
  if (!needsDur && !needsTitle) return;
  const sig = `${vid}:${dur}:${needsTitle ? title : ''}`;
  if (sig === lastMetaSentKey) return;
  lastMetaSentKey = sig;
  sendWatchOp({ op: 'control', cmd: 'meta', videoId: vid, duration: dur, title: needsTitle ? title : undefined }, { silent: true });
}

function handleLocalTrackEnded() {
  const st = W.state;
  if (ytDestroying || !st.current || !st.playing || Date.now() < applyingRemoteUntil) return;
  const dur = safeDuration();
  const cur = safeCurrentTime();
  if (dur > 6 && cur < dur - 5) return;
  const rev = st.rev;
  clearTimeout(endedFallbackTimer);
  if (st.repeatMode === 'one') {
    applyingRemoteUntil = Date.now() + 1000;
    try { ytPlayer?.seekTo?.(0, true); ytPlayer?.playVideo?.(); } catch {}
    if (W.canControl) {
      sendWatchOp({ op: 'ended', expectedRev: rev }, { silent: true });
    } else {
      endedFallbackTimer = setTimeout(() => {
        if (W.joined && W.state.rev === rev && W.state.playing) sendWatchOp({ op: 'ended', expectedRev: rev }, { silent: true });
      }, 1500);
    }
    return;
  }
  if (W.canControl) {
    sendWatchOp({ op: 'ended', expectedRev: rev }, { silent: true });
  } else if (st.autoplayQueue && st.queue.length > 0) {
    endedFallbackTimer = setTimeout(() => {
      if (W.joined && W.state.rev === rev && W.state.playing) sendWatchOp({ op: 'ended', expectedRev: rev }, { silent: true });
    }, 1800);
  }
}

function syncPlayerToState({ forceSeek = false, exact = false } = {}) {
  if (!W.joined || !W.ytConsent) return;
  const st = W.state;
  if (!st.current) {
    loadedVideoId = '';
    W.autoplayBlocked = false;
    if (ytPlayer && ytReady) {
      applyingRemoteUntil = Date.now() + 800;
      try { ytPlayer.stopVideo(); } catch {}
    }
    renderUnlockOverlay();
    return;
  }
  if (!ytPlayer || !ytReady) {
    ensureYtPlayer();
    return;
  }
  const vid = st.current.videoId;
  const targetSec = expectedTimeSec();
  const rate = Number(st.playbackRate) || 1;
  const YTState = window.YT?.PlayerState || { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
  applyingRemoteUntil = Date.now() + 1100;

  try {
    if (loadedVideoId !== vid) {
      loadedVideoId = vid;
      W.autoplayBlocked = false;
      if (st.playing) {
        ytPlayer.loadVideoById({ videoId: vid, startSeconds: targetSec });
      } else {
        ytPlayer.cueVideoById({ videoId: vid, startSeconds: targetSec });
      }
      applyLocalAudioToPlayer();
      try { ytPlayer.setPlaybackRate(rate); } catch {}
    } else {
      const pState = ytPlayer.getPlayerState?.();
      const curSec = safeCurrentTime();
      const drift = Math.abs(curSec - targetSec);
      const threshold = exact ? 0.12 : (forceSeek ? 0.35 : (st.playing ? 1.15 : 0.45));
      try {
        if (Math.abs((ytPlayer.getPlaybackRate?.() || 1) - rate) > 0.05) ytPlayer.setPlaybackRate(rate);
      } catch {}
      if (drift > threshold && !scrubbing) {
        ytPlayer.seekTo(targetSec, true);
      }
      if (st.playing && pState !== YTState.PLAYING && pState !== YTState.BUFFERING) {
        ytPlayer.playVideo();
      } else if (!st.playing && (pState === YTState.PLAYING || pState === YTState.BUFFERING)) {
        ytPlayer.pauseVideo();
      }
      applyLocalAudioToPlayer();
    }
  } catch (e) {
    warnCatch('YouTube-Sync', e);
  }

  clearTimeout(autoplayCheckTimer);
  if (st.playing) {
    autoplayCheckTimer = setTimeout(() => {
      if (!W.joined || !W.state.playing || !ytPlayer || !ytReady) return;
      try {
        const ps = ytPlayer.getPlayerState?.();
        if (ps !== YTState.PLAYING && ps !== YTState.BUFFERING) {
          W.autoplayBlocked = true;
          renderUnlockOverlay();
          renderMini();
        }
      } catch {}
    }, 1500);
  } else {
    W.autoplayBlocked = false;
    renderUnlockOverlay();
  }
}

function applyWatchPayload(data, { fromBroadcast = false } = {}) {
  if (!data) return;
  if (!fromBroadcast) lastServerSyncAt = Date.now();
  if (Number.isFinite(Number(data.serverNowMs)) && Number(data.serverNowMs) > 0) {
    const measured = Number(data.serverNowMs) - Date.now();
    W.serverOffsetMs = W.loaded ? Math.round(W.serverOffsetMs * 0.6 + measured * 0.4) : measured;
  }
  const incoming = data.watch || data.snapshot;
  if (!incoming || typeof incoming !== 'object') return;
  const prevRev = W.state.rev;
  const prevPlaying = W.state.playing;
  const prevVid = W.state.current?.videoId || '';
  const prevAnchor = W.state.anchorServerMs;
  const prevBase = W.state.baseTimeSec;
  const prevRate = W.state.playbackRate;

  // Bei älteren Broadcast-Paketen nicht zurückrollen
  if (fromBroadcast && Number(incoming.rev || 0) < prevRev) return;

  W.loaded = true;
  const prevAutoReason = W.state.autoPausedReason || '';
  if (incoming.full !== false) {
    W.state = {
      rev: Number(incoming.rev) || 0,
      updatedAtMs: Number(incoming.updatedAtMs) || 0,
      current: incoming.current || null,
      playing: Boolean(incoming.current && incoming.playing),
      baseTimeSec: Number(incoming.baseTimeSec) || 0,
      anchorServerMs: Number(incoming.anchorServerMs) || 0,
      playSessionStartMs: Number(incoming.playSessionStartMs) || 0,
      autoPausedReason: String(incoming.autoPausedReason || ''),
      latestWinAt: Number(incoming.latestWinAt) || 0,
      playbackRate: Number(incoming.playbackRate) || 1,
      repeatMode: incoming.repeatMode || 'off',
      autoplayQueue: incoming.autoplayQueue !== false,
      allowedUsers: Array.isArray(incoming.allowedUsers) ? incoming.allowedUsers : [],
      allowAllPlayers: Boolean(incoming.allowAllPlayers),
      queue: Array.isArray(incoming.queue) ? incoming.queue : W.state.queue,
      history: Array.isArray(incoming.history) ? incoming.history : W.state.history,
      listeners: Array.isArray(incoming.listeners) ? incoming.listeners : W.state.listeners
    };
  } else {
    // Kompakter Echtzeit-Snapshot für sofortige Wiedergabe-Sync
    W.state.rev = Number(incoming.rev) || W.state.rev;
    W.state.updatedAtMs = Number(incoming.updatedAtMs) || W.state.updatedAtMs;
    W.state.current = incoming.current || null;
    W.state.playing = Boolean(incoming.current && incoming.playing);
    W.state.baseTimeSec = Number(incoming.baseTimeSec) || 0;
    W.state.anchorServerMs = Number(incoming.anchorServerMs) || 0;
    if (incoming.playSessionStartMs !== undefined) W.state.playSessionStartMs = Number(incoming.playSessionStartMs) || 0;
    if (incoming.autoPausedReason !== undefined) W.state.autoPausedReason = String(incoming.autoPausedReason || '');
    if (incoming.latestWinAt !== undefined) W.state.latestWinAt = Number(incoming.latestWinAt) || 0;
    W.state.playbackRate = Number(incoming.playbackRate) || 1;
    if (incoming.repeatMode) W.state.repeatMode = incoming.repeatMode;
    if (typeof incoming.autoplayQueue === 'boolean') W.state.autoplayQueue = incoming.autoplayQueue;
    if (Array.isArray(incoming.allowedUsers)) W.state.allowedUsers = incoming.allowedUsers;
    if (typeof incoming.allowAllPlayers === 'boolean') W.state.allowAllPlayers = incoming.allowAllPlayers;
    if (Array.isArray(incoming.listeners)) W.state.listeners = incoming.listeners;
  }

  if (!W.state.current && W.armRemoveTrack) {
    W.armRemoveTrack = false;
    clearTimeout(armRemoveTimer);
  }
  if (W.joined && !W.state.playing && W.state.autoPausedReason && W.state.autoPausedReason !== prevAutoReason) {
    const msg = autoPauseMessage(W.state.autoPausedReason);
    if (msg) toast(msg);
  }

  W.isGm = Boolean(ctx?.canControl?.());
  W.canControl = computeLocalCanControl();

  const playbackChanged =
    prevVid !== (W.state.current?.videoId || '') ||
    prevPlaying !== W.state.playing ||
    prevAnchor !== W.state.anchorServerMs ||
    prevBase !== W.state.baseTimeSec ||
    prevRate !== W.state.playbackRate;

  const seekJump = Math.abs((Number(W.state.baseTimeSec) || 0) - (Number(prevBase) || 0)) > 0.35
    || Math.abs((Number(W.state.anchorServerMs) || 0) - (Number(prevAnchor) || 0)) > 350;
  if (W.joined && (playbackChanged || !loadedVideoId)) {
    syncPlayerToState({ forceSeek: playbackChanged, exact: seekJump });
  }
  renderWatchChrome();
  notifySide();
}

function autoPauseMessage(reason) {
  if (reason === 'empty') return '⏸ Stream pausiert – seit über 5 Min. war niemand mehr im Stream.';
  if (reason === 'inactive_2h') return '⏸ Stream nach 2 Std. ohne geöffnetes Fenster automatisch pausiert. Klicke auf ▶ zum Fortsetzen.';
  if (reason === 'limit_3h') return '⏸ Stream nach 3 Std. Dauerbetrieb automatisch pausiert. Klicke auf ▶ zum Fortsetzen.';
  return '';
}

function broadcastWatchState(watch, serverNowMs) {
  if (!watch) return;
  const campId = ctx?.getCampId?.() || '';
  if (!campId) return;
  const nowMs = serverNowMs || serverNow();
  const snapshot = {
    full: false,
    rev: watch.rev,
    updatedAtMs: watch.updatedAtMs,
    current: watch.current,
    playing: watch.playing,
    baseTimeSec: watch.baseTimeSec,
    anchorServerMs: watch.anchorServerMs,
    playSessionStartMs: watch.playSessionStartMs,
    autoPausedReason: watch.autoPausedReason,
    latestWinAt: watch.latestWinAt,
    playbackRate: watch.playbackRate,
    repeatMode: watch.repeatMode,
    autoplayQueue: watch.autoplayQueue,
    allowedUsers: watch.allowedUsers,
    allowAllPlayers: watch.allowAllPlayers,
    listeners: watch.listeners
  };
  try {
    ctx?.sendRtc?.({
      type: 'map_watch_state',
      campaignId: campId,
      senderTabId: LIVE_TAB_ID,
      serverNowMs: nowMs,
      snapshot
    });
  } catch (e) { warnCatch('Watch-State RTC', e); }
  ctx?.sendLive?.({
    type: 'map_watch',
    campaignId: campId,
    senderTabId: LIVE_TAB_ID,
    serverNowMs: nowMs,
    snapshot
  });
}
function emitInstantSeek(timeSec) {
  const sec = Math.max(0, Number(timeSec) || 0);
  const now = serverNow();
  W.state.baseTimeSec = sec;
  W.state.anchorServerMs = now;
  const campId = ctx?.getCampId?.() || '';
  const pkt = {
    type: 'map_watch_seek',
    campaignId: campId,
    senderTabId: LIVE_TAB_ID,
    timeSec: sec,
    playing: Boolean(W.state.playing),
    playbackRate: Number(W.state.playbackRate) || 1,
    videoId: W.state.current?.videoId || '',
    anchorServerMs: now,
    serverNowMs: now
  };
  try { ctx?.sendRtc?.(pkt); } catch (e) { warnCatch('Watch-Seek RTC', e); }
  broadcastWatchState(W.state, now);
}
export function handleWatchRtcSeek(pkt) {
  if (!pkt || pkt.type !== 'map_watch_seek') return;
  if (pkt.senderTabId && pkt.senderTabId === LIVE_TAB_ID) return;
  const campId = ctx?.getCampId?.() || '';
  if (campId && pkt.campaignId && pkt.campaignId !== campId) return;
  if (!W.joined || !W.state.current) return;
  if (pkt.videoId && W.state.current.videoId && pkt.videoId !== W.state.current.videoId) return;
  const timeSec = Number(pkt.timeSec);
  if (!Number.isFinite(timeSec)) return;
  if (Number.isFinite(Number(pkt.serverNowMs)) && Number(pkt.serverNowMs) > 0) {
    const measured = Number(pkt.serverNowMs) - Date.now();
    W.serverOffsetMs = Math.round(W.serverOffsetMs * 0.65 + measured * 0.35);
  }
  W.state.baseTimeSec = Math.max(0, timeSec);
  W.state.anchorServerMs = Number(pkt.anchorServerMs) || serverNow();
  if (typeof pkt.playing === 'boolean') W.state.playing = pkt.playing;
  if (pkt.playbackRate) W.state.playbackRate = Number(pkt.playbackRate) || W.state.playbackRate;
  syncPlayerToState({ forceSeek: true, exact: true });
  updateProgressUi();
}

async function sendWatchOp(payload, { silent = false, broadcast = true } = {}) {
  if (!ctx?.post) return null;
  const prevPlaying = W.state.playing;
  const data = await ctx.post({
    action: 'watch',
    tabId: LIVE_TAB_ID,
    winOpen: Boolean(W.winOpen),
    joined: Boolean(W.joined),
    ...payload
  });
  if (!data?.ok) {
    if (!silent && data?.error) toast(data.error);
    return null;
  }
  const serverAutoPaused = Boolean(prevPlaying && data.watch && !data.watch.playing && data.watch.autoPausedReason);
  applyWatchPayload(data, { fromBroadcast: false });
  if ((broadcast || serverAutoPaused) && payload.op !== 'load') {
    broadcastWatchState(data.watch, data.serverNowMs);
  }
  return data;
}

export async function loadWatchState({ quiet = true } = {}) {
  if (!ctx?.post || !ctx.getCampId?.()) return null;
  const data = await ctx.post({ action: 'watch', op: 'load', tabId: LIVE_TAB_ID });
  if (data?.ok) {
    applyWatchPayload(data, { fromBroadcast: false });
    return data;
  }
  if (!quiet && data?.error) toast(data.error);
  return null;
}

export async function joinWatch({ openWindow = true, grantConsent = false } = {}) {
  if (!ctx?.post) return;
  W.joined = true;
  if (grantConsent) W.ytConsent = true;
  if (openWindow) W.winOpen = true;
  ensureRoot();
  applyWindowVisibility();
  renderWatchChrome();
  notifySide();
  startWatchTimers();
  const [data] = await Promise.all([
    sendWatchOp({ op: 'join', winOpen: Boolean(W.winOpen) }, { silent: false, broadcast: true }),
    W.ytConsent ? ensureYtPlayer() : Promise.resolve(null)
  ]);
  if (data?.ok && W.ytConsent) syncPlayerToState({ forceSeek: true });
}

export async function leaveWatch({ keepalive = false } = {}) {
  const wasJoined = W.joined;
  W.joined = false;
  W.winOpen = false;
  W.settingsOpen = false;
  W.autoplayBlocked = false;
  W.armRemoveTrack = false;
  clearTimeout(armRemoveTimer);
  stopWatchTimers();
  destroyYtPlayer();
  applyWindowVisibility();
  renderWatchChrome();
  notifySide();
  if (!wasJoined || !ctx?.getCampId?.()) return;
  if (keepalive && ctx.leaveKeepalive) {
    ctx.leaveKeepalive();
    return;
  }
  await sendWatchOp({ op: 'leave', reason: 'explicit' }, { silent: true, broadcast: true });
}

export function openWatchWindow(tab = '') {
  if (!W.joined) {
    joinWatch({ openWindow: true });
    if (tab) W.winTab = tab;
    return;
  }
  const wasClosed = !W.winOpen;
  W.winOpen = true;
  if (tab && ['player', 'queue', 'history', 'perms'].includes(tab)) W.winTab = tab;
  ensureRoot();
  applyWindowVisibility();
  renderWatchChrome();
  notifySide();
  if (wasClosed) {
    // Fenster-Öffnen dem Server melden, damit der 2-Stunden-Inaktivitätstimer zurückgesetzt wird
    sendWatchOp({ op: 'ping', winOpen: true }, { silent: true, broadcast: false });
  }
}

export function closeWatchWindowKeepAudio() {
  if (!W.joined) {
    W.winOpen = false;
    applyWindowVisibility();
    notifySide();
    return;
  }
  W.winOpen = false;
  W.settingsOpen = false;
  W.armRemoveTrack = false;
  clearTimeout(armRemoveTimer);
  applyWindowVisibility();
  renderWatchChrome();
  notifySide();
  toast('Fenster geschlossen – der Ton läuft im Hintergrund weiter.');
}

function startWatchTimers() {
  stopWatchTimers();
  uiTickTimer = setInterval(() => {
    if (!W.joined) return;
    updateProgressUi();
    // Sanfte Drift-Korrektur mit Cooldown (verhindert Re-Buffering-Stottern bei kleinem Netz-Jitter)
    if (ytPlayer && ytReady && W.state.current && W.state.playing && !scrubbing && Date.now() > applyingRemoteUntil) {
      const YTState = window.YT?.PlayerState || { PLAYING: 1, BUFFERING: 3 };
      const ps = ytPlayer.getPlayerState?.();
      if (ps === YTState.PLAYING) {
        const diff = Math.abs(safeCurrentTime() - expectedTimeSec());
        const nowLocal = Date.now();
        if (diff > 1.65 && nowLocal - lastDriftSeekAt >= 4500) {
          lastDriftSeekAt = nowLocal;
          applyingRemoteUntil = nowLocal + 1100;
          try { ytPlayer.seekTo(expectedTimeSec(), true); } catch {}
        }
        reportVideoMetaIfNeeded();
      }
      // Prüfen ob 2h ohne Fenster oder 3h Dauerbetrieb erreicht sind -> Server-Auto-Pause auslösen
      const now = serverNow();
      if (now - lastAutoCheckMs > 15000) {
        const sess = Number(W.state.playSessionStartMs) || Number(W.state.anchorServerMs) || 0;
        const winAt = Number(W.state.latestWinAt) || 0;
        const hit3h = sess > 0 && (now - sess) >= WATCH_MAX_CONTINUOUS_MS;
        const hit2h = !W.winOpen && winAt > 0 && sess > 0 && (now - winAt) >= WATCH_IDLE_WINDOW_MS && (now - sess) >= WATCH_IDLE_WINDOW_MS;
        if (hit3h || hit2h) {
          lastAutoCheckMs = now;
          sendWatchOp({ op: 'ping', winOpen: Boolean(W.winOpen) }, { silent: true, broadcast: true });
        }
      }
    }
  }, 500);
  pingTimer = setInterval(() => {
    if (W.joined) sendWatchOp({ op: 'ping', winOpen: Boolean(W.winOpen) }, { silent: true, broadcast: false });
  }, 20000);
  pollTimer = setInterval(() => {
    if (W.joined && Date.now() - lastServerSyncAt >= 10000) loadWatchState({ quiet: true });
  }, 15000);
}

function stopWatchTimers() {
  clearInterval(uiTickTimer);
  clearInterval(pingTimer);
  clearInterval(pollTimer);
  uiTickTimer = 0;
  pingTimer = 0;
  pollTimer = 0;
}

export function handleWatchLiveEvent(msg) {
  if (!msg || (msg.type !== 'map_watch' && msg.type !== 'map_watch_state')) return;
  if (!ctx?.getCampId?.() || msg.campaignId !== ctx.getCampId()) return;
  if (msg.senderTabId && msg.senderTabId === LIVE_TAB_ID) return;
  const prevRev = Number(W.state.rev || 0);
  const nextRev = Number(msg.snapshot?.rev || 0);
  applyWatchPayload({ watch: msg.snapshot, serverNowMs: msg.serverNowMs }, { fromBroadcast: true });
  // Vollständige Merkliste & Historie nur bei tatsächlicher Revisionserhöhung nachladen (kein Request-Sturm bei Join/Leave)
  if (nextRev > prevRev) {
    loadWatchState({ quiet: true });
  }
}

export function getWatchTabBadge() {
  if (W.joined) return { active: true, playing: Boolean(W.state.playing), joined: true, listeners: (W.state.listeners || []).length };
  const playing = Boolean(W.state.current && W.state.playing);
  const listeners = (W.state.listeners || []).length;
  return { active: playing || listeners > 0, playing, joined: false, listeners };
}

export function setLocalVolume(vol, { unmuteIfPositive = true } = {}) {
  W.localVol = clamp(Math.round(Number(vol) || 0), 0, 100);
  if (unmuteIfPositive && W.localVol > 0 && W.localMuted) W.localMuted = false;
  saveVolPrefs();
  applyLocalAudioToPlayer();
  syncVolumeInputs();
}

export function toggleLocalMute() {
  W.localMuted = !W.localMuted;
  if (!W.localMuted && W.localVol <= 0) W.localVol = 50;
  saveVolPrefs();
  applyLocalAudioToPlayer();
  syncVolumeInputs();
}

function syncVolumeInputs() {
  const effectiveVol = W.localMuted ? 0 : W.localVol;
  const icoHtml = volIconHtml(W.localMuted, W.localVol);
  document.querySelectorAll('[data-wt-vol-range]').forEach((el) => {
    if (String(el.value) !== String(effectiveVol)) el.value = String(effectiveVol);
  });
  document.querySelectorAll('[data-wt-vol-ico]').forEach((el) => {
    el.innerHTML = icoHtml;
  });
  document.querySelectorAll('[data-wt-vol-pct]').forEach((el) => {
    el.textContent = `${effectiveVol}%`;
  });
}

function isMobileViewport() {
  return window.innerWidth <= 800 || (window.innerHeight <= 540 && window.matchMedia?.('(pointer: coarse)')?.matches);
}

function clampWindowGeom() {
  if (!winEl || isMobileViewport() || W.winMax) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = clamp(W.winSize?.w || 600, 360, Math.max(360, vw - 24));
  const h = clamp(W.winSize?.h || 540, 380, Math.max(380, vh - 24));
  const defX = Math.max(12, Math.round((vw - w) / 2));
  const defY = Math.max(12, Math.round((vh - h) / 2));
  const x = clamp(W.winPos?.x ?? defX, 8, Math.max(8, vw - w - 8));
  const y = clamp(W.winPos?.y ?? defY, 8, Math.max(8, vh - 80));
  winEl.style.left = `${x}px`;
  winEl.style.top = `${y}px`;
  winEl.style.width = `${w}px`;
  winEl.style.height = `${h}px`;
}

function applyWindowVisibility() {
  if (!rootEl || !winEl || !miniEl) return;
  const showWin = W.joined && W.winOpen;
  const showMini = W.joined && !W.winOpen;
  winEl.classList.toggle('wt-win-open', showWin);
  winEl.classList.toggle('wt-win-closed', W.joined && !W.winOpen);
  winEl.classList.toggle('wt-win-off', !W.joined);
  winEl.classList.toggle('wt-win-max', Boolean(W.winMax));
  winEl.setAttribute('aria-hidden', showWin ? 'false' : 'true');
  if (showWin && !W.winMax && !isMobileViewport()) clampWindowGeom();
  else if (W.winMax || isMobileViewport()) {
    winEl.style.left = '';
    winEl.style.top = '';
    winEl.style.width = '';
    winEl.style.height = '';
  }
  miniEl.hidden = !showMini;
}

function ensureRoot() {
  if (rootEl && document.body.contains(rootEl)) return rootEl;
  rootEl = document.createElement('div');
  rootEl.id = 'mapWatchRoot';
  rootEl.className = 'wt-root';
  rootEl.innerHTML = `
    <section id="mapWatchWin" class="wt-win wt-win-off" role="dialog" aria-label="Stream-Player" aria-hidden="true">
      <header id="wtWinHead" class="wt-head"></header>
      <div id="wtSearchBar" class="wt-search-wrap"></div>
      <nav id="wtTabsBar" class="wt-tabs" role="tablist" aria-label="Stream-Bereiche"></nav>
      <div id="wtPlayerRegion" class="wt-player-region">
        <div id="wtStageBox" class="wt-stage-box">
          <div id="wtPlayerHost" class="wt-player-host"></div>
          <div id="wtEmptyOverlay" class="wt-empty-overlay"></div>
          <div id="wtClickShield" class="wt-click-shield" data-wt="stage-click"></div>
          <div id="wtUnlockOverlay" class="wt-unlock-overlay" hidden>
            <button type="button" class="btn btn-pri wt-unlock-btn" data-wt="unlock-autoplay">${icon('volumeOn', 'w-4 h-4')} Wiedergabe &amp; Ton aktivieren</button>
          </div>
          <div id="wtSettingsPop" class="wt-settings-pop" hidden></div>
        </div>
        <div id="wtControlsBar" class="wt-controls"></div>
      </div>
      <div id="wtPanelRegion" class="wt-panel-region" hidden></div>
      <div class="wt-resize-handle" data-wt="win-resize" aria-hidden="true" title="Fenstergröße ziehen"></div>
    </section>
    <div id="mapWatchMini" class="wt-mini" hidden></div>
  `;
  document.body.appendChild(rootEl);
  winEl = rootEl.querySelector('#mapWatchWin');
  miniEl = rootEl.querySelector('#mapWatchMini');
  bindRootEvents();
  return rootEl;
}

function renderHead() {
  const head = rootEl?.querySelector('#wtWinHead');
  if (!head) return;
  const st = W.state;
  const listeners = Array.isArray(st.listeners) ? st.listeners : [];
  const names = listeners.map((l) => l.user).join(', ');
  const statusPill = st.current
    ? (st.playing ? '<span class="wt-pill live">● LIVE</span>' : `<span class="wt-pill paused">${icon('pause', 'w-3 h-3')} PAUSE</span>`)
    : '<span class="wt-pill idle">BEREIT</span>';
  const html = `
    <div class="wt-head-drag" data-wt="win-drag" title="Zum Verschieben ziehen (Doppelklick: Vergrößern)">
      <span class="wt-head-title inline-flex items-center gap-1.5">${icon('tv', 'w-4 h-4')} Stream</span>
      ${statusPill}
      <span class="wt-pill listeners inline-flex items-center gap-1" title="${esc(names ? 'Aktiv im Stream: ' + names : 'Noch keine Zuhörer')}">${icon('users', 'w-3 h-3')} ${listeners.length}</span>
    </div>
    <div class="wt-head-acts">
      <button type="button" class="btn wt-icon-btn" data-wt="win-max" title="${W.winMax ? 'Normale Größe' : 'Vergrößern'}" aria-label="Fenstergröße umschalten">${icon(W.winMax ? 'minimize' : 'maximize', 'w-3.5 h-3.5')}</button>
      <button type="button" class="btn wt-icon-btn" data-wt="win-close" title="Fenster schließen (Ton läuft weiter)" aria-label="Fenster schließen, Ton läuft weiter">${icon('close', 'w-3.5 h-3.5')}</button>
      <button type="button" class="btn btn-reset wt-leave-btn" data-wt="leave" title="Stream verlassen und Ton stoppen">Verlassen</button>
    </div>`;
  if (head.dataset.sig !== html) {
    head.dataset.sig = html;
    head.innerHTML = html;
  }
}

function renderSearchBar() {
  const wrap = rootEl?.querySelector('#wtSearchBar');
  if (!wrap) return;
  const active = document.activeElement;
  if (active && wrap.contains(active) && active.matches('input')) return;
  const modeKey = W.canControl ? 'ctrl' : 'view';
  if (wrap.dataset.mode === modeKey) return;
  wrap.dataset.mode = modeKey;
  if (W.canControl) {
    wrap.innerHTML = `
      <form class="wt-search-form" data-wt="play-form">
        <input id="wtUrlInput" type="text" class="inp wt-url-inp" placeholder="YouTube-Link oder Video-ID einfügen (Enter = Abspielen)…" autocomplete="off" spellcheck="false" aria-label="YouTube-Link einfügen">
        <button type="submit" class="btn btn-pri wt-search-btn" title="Video sofort für alle abspielen">${icon('play', 'w-3.5 h-3.5')} Abspielen</button>
        <button type="button" class="btn wt-search-btn" data-wt="quick-queue" title="Zur Merkliste hinzufügen">${icon('plus', 'w-3.5 h-3.5')} Vormerken</button>
      </form>`;
  } else {
    wrap.innerHTML = `<div class="wt-viewer-note inline-flex items-center gap-1.5">${icon('lock', 'w-3.5 h-3.5')}<span>Du hörst/schaust im synchronisierten Stream mit. Deine Lautstärke ist lokal – Steuerung haben Spielleitung &amp; freigegebene Spieler.</span></div>`;
  }
}

function renderTabsBar() {
  const bar = rootEl?.querySelector('#wtTabsBar');
  if (!bar) return;
  const qCnt = (W.state.queue || []).length;
  const hCnt = (W.state.history || []).length;
  const tabBtn = (id, label) => `<button type="button" role="tab" aria-selected="${W.winTab === id ? 'true' : 'false'}" class="wt-tab ${W.winTab === id ? 'on' : ''}" data-wt="win-tab" data-tab="${id}">${label}</button>`;
  const html = `
    ${tabBtn('player', `<span class="inline-flex items-center gap-1">${icon('play', 'w-3.5 h-3.5')}Player</span>`)}
    ${tabBtn('queue', `<span class="inline-flex items-center gap-1">${icon('list', 'w-3.5 h-3.5')}Merkliste${qCnt ? ` (${qCnt})` : ''}</span>`)}
    ${tabBtn('history', `<span class="inline-flex items-center gap-1">${icon('clock', 'w-3.5 h-3.5')}Historie${hCnt ? ` (${hCnt})` : ''}</span>`)}
    ${W.isGm ? tabBtn('perms', `<span class="inline-flex items-center gap-1">${icon('shield', 'w-3.5 h-3.5')}Rechte</span>`) : ''}`;
  if (bar.dataset.sig !== html) {
    bar.dataset.sig = html;
    bar.innerHTML = html;
  }
}

function renderPlayerRegion() {
  const reg = rootEl?.querySelector('#wtPlayerRegion');
  const stageBox = rootEl?.querySelector('#wtStageBox');
  const emptyOv = rootEl?.querySelector('#wtEmptyOverlay');
  const shield = rootEl?.querySelector('#wtClickShield');
  const ctrlBar = rootEl?.querySelector('#wtControlsBar');
  if (!reg || !stageBox || !emptyOv || !ctrlBar) return;

  const isPlayerTab = W.winTab === 'player';
  reg.classList.toggle('wt-compact-player', !isPlayerTab);
  stageBox.classList.toggle('wt-stage-audio-only', !isPlayerTab);

  const cur = W.state.current;
  const hostEl = rootEl?.querySelector('#wtPlayerHost');
  if (hostEl) hostEl.classList.toggle('is-empty', !cur || !W.ytConsent);
  if (!W.ytConsent) {
    emptyOv.hidden = false;
    emptyOv.innerHTML = `<div class="wt-empty-inner">
      <strong>${icon('shield', 'w-4 h-4')} Externer Dienst: YouTube (2-Klick-Schutz)</strong>
      <p>Erst nach deiner Bestätigung werden YouTube-Player (<code>youtube-nocookie.com</code>), Skripte und Vorschaubilder (<code>i.ytimg.com</code>) geladen. Dabei wird technisch bedingt deine IP-Adresse an YouTube/Google übertragen.</p>
      <button type="button" class="btn btn-pri" data-wt="yt-consent">${icon('play', 'w-3.5 h-3.5')} YouTube-Inhalte für diese Sitzung laden</button>
    </div>`;
  } else if (!cur) {
    emptyOv.hidden = false;
    emptyOv.innerHTML = `<div class="wt-empty-inner"><strong>Noch kein Video aktiv</strong><p>${W.canControl ? 'Füge oben einen YouTube-Link ein und drücke Enter, um ein Video für alle im Stream zu starten.' : 'Warte darauf, dass die Spielleitung oder ein erlaubter Spieler ein Video startet.'}</p></div>`;
  } else {
    emptyOv.hidden = true;
    emptyOv.innerHTML = '';
  }

  if (shield) {
    shield.title = W.canControl ? 'Klicken: Abspielen/Pause für alle · Doppelklick: Vollbild' : 'Synchronisierter Stream (Steuerung durch Spielleitung / erlaubte Spieler)';
    shield.classList.toggle('can-ctrl', W.canControl);
  }

  renderUnlockOverlay();
  renderSettingsPopover();

  const effectiveVol = W.localMuted ? 0 : W.localVol;
  const volIco = volIconHtml(W.localMuted, W.localVol);
  const rep = W.state.repeatMode || 'off';
  const repIcon = rep === 'one'
    ? `<span class="inline-flex items-center gap-0.5">${icon('refresh', 'w-3.5 h-3.5')}<span style="font-size:9px;font-weight:800">1</span></span>`
    : icon('refresh', 'w-3.5 h-3.5');
  const repTitle = rep === 'one' ? 'Wiederholen: Aktuelles Video (Klick zum Wechseln)' : (rep === 'queue' ? 'Wiederholen: Merkliste (Klick zum Wechseln)' : 'Wiederholen: Aus (Klick zum Aktivieren)');
  const durSec = safeDuration();
  const maxVal = Math.max(1, Math.round(durSec || 100));
  const titleText = cur ? cur.title : 'Kein Video geladen';
  const rateBadge = Number(W.state.playbackRate || 1) !== 1 ? `<span class="wt-rate-tag">${W.state.playbackRate}×</span>` : '';
  const autoMsg = (!W.state.playing && cur && W.state.autoPausedReason) ? autoPauseMessage(W.state.autoPausedReason) : '';
  const removeBtn = (W.canControl && cur)
    ? `<button type="button" class="btn btn-reset wt-rm-btn ${W.armRemoveTrack ? 'armed' : ''}" data-wt="stop-track" title="${W.armRemoveTrack ? 'Erneut klicken, um das aktive Video komplett zu entfernen' : 'Aktuelles Video aus dem Player entfernen (Doppelabfrage)'}" aria-label="Aktuelles Video entfernen">${W.armRemoveTrack ? `${icon('alertTriangle', 'w-3.5 h-3.5')} Entfernen? (2/2)` : icon('trash', 'w-3.5 h-3.5')}</button>`
    : '';

  const sig = JSON.stringify([
    cur?.videoId || '',
    titleText,
    cur?.addedBy || '',
    cur?.note || '',
    Boolean(W.state.playing),
    autoMsg,
    Boolean(W.armRemoveTrack),
    rep,
    Number(W.state.playbackRate || 1),
    Boolean(W.canControl),
    Boolean((W.state.queue || []).length),
    Boolean(W.settingsOpen),
    Boolean(isPlayerTab),
    maxVal
  ]);

  if (ctrlBar.dataset.sig !== sig) {
    const active = document.activeElement;
    if (active && ctrlBar.contains(active) && active.matches('input[type="range"]')) {
      return;
    }
    ctrlBar.dataset.sig = sig;
    ctrlBar.innerHTML = `
      ${autoMsg ? `<div class="wt-autopause-banner">${esc(autoMsg)}</div>` : ''}
      <div class="wt-now-row">
        <div class="wt-now-meta">
          <strong class="wt-now-title" title="${esc(titleText)}">${esc(titleText)}</strong>
          ${cur?.addedBy ? `<small class="wt-now-sub">von ${esc(cur.addedBy)}${cur.note ? ' · ' + esc(cur.note) : ''}</small>` : ''}
        </div>
        ${rateBadge}
        ${removeBtn}
      </div>
      <div class="wt-seek-row">
        <span id="wtTimeCur" class="wt-time">0:00</span>
        <input id="wtSeekRange" type="range" class="wt-seek" min="0" max="${maxVal}" step="1" value="0" ${W.canControl && cur ? '' : 'disabled'} aria-label="Videoposition">
        <span id="wtTimeDur" class="wt-time">${durSec > 0 ? fmtSec(durSec) : '--:--'}</span>
      </div>
      <div class="wt-ctrl-row">
        <div class="wt-ctrl-left">
          <button type="button" class="btn wt-cbtn" data-wt="prev" ${W.canControl && cur ? '' : 'disabled'} title="Zurück / Neustart" aria-label="Vorheriges Video">${icon('chevronLeft', 'w-3.5 h-3.5')}</button>
          <button type="button" class="btn btn-pri wt-cbtn wt-play-btn" data-wt="toggle-play" ${W.canControl && cur ? '' : 'disabled'} title="${W.state.playing ? 'Für alle pausieren' : 'Für alle abspielen'}" aria-label="${W.state.playing ? 'Pausieren' : 'Abspielen'}">${icon(W.state.playing ? 'pause' : 'play', 'w-3.5 h-3.5')}</button>
          <button type="button" class="btn wt-cbtn" data-wt="next" ${W.canControl && (W.state.queue || []).length ? '' : 'disabled'} title="Nächstes Video aus Merkliste" aria-label="Nächstes Video">${icon('chevronRight', 'w-3.5 h-3.5')}</button>
          <button type="button" class="btn wt-cbtn ${rep !== 'off' ? 'on' : ''}" data-wt="cycle-repeat" ${W.canControl ? '' : 'disabled'} title="${esc(repTitle)}" aria-label="Wiederholen umschalten">${repIcon}</button>
        </div>
        <div class="wt-ctrl-vol" title="Deine eigene Lautstärke (nur für dich)">
          <button type="button" class="btn wt-cbtn" data-wt="mute" data-wt-vol-ico aria-label="Stummschalten">${volIco}</button>
          <input type="range" class="wt-vol-slider" min="0" max="100" step="1" value="${effectiveVol}" data-wt-vol-range aria-label="Eigene Lautstärke">
          <span class="wt-vol-pct" data-wt-vol-pct>${effectiveVol}%</span>
        </div>
        <div class="wt-ctrl-right">
          <button type="button" class="btn wt-cbtn ${W.settingsOpen ? 'on' : ''}" data-wt="toggle-settings" title="YouTube-Einstellungen (Geschwindigkeit, Wiederholen, Untertitel, Qualität)" aria-label="YouTube-Einstellungen">${icon('settings', 'w-3.5 h-3.5')}</button>
          <button type="button" class="btn wt-cbtn" data-wt="fullscreen" ${cur && isPlayerTab ? '' : 'disabled'} title="Vollbild umschalten" aria-label="Vollbild">${icon('maximize', 'w-3.5 h-3.5')}</button>
        </div>
      </div>`;
  }
  updateProgressUi();
}

function updateProgressUi() {
  if (!rootEl || !W.joined || scrubbing) return;
  const cur = W.state.current;
  const curSec = cur ? (ytPlayer && ytReady && W.state.playing ? safeCurrentTime() : expectedTimeSec()) : 0;
  const durSec = cur ? safeDuration() : 0;
  const range = rootEl.querySelector('#wtSeekRange');
  const curEl = rootEl.querySelector('#wtTimeCur');
  const durEl = rootEl.querySelector('#wtTimeDur');
  if (curEl) curEl.textContent = fmtSec(curSec);
  if (durEl) durEl.textContent = durSec > 0 ? fmtSec(durSec) : '--:--';
  if (range) {
    const maxVal = Math.max(1, Math.round(durSec || 100));
    if (range.max !== String(maxVal)) range.max = String(maxVal);
    range.value = String(clamp(Math.round(curSec), 0, maxVal));
  }
}

function renderUnlockOverlay() {
  const ov = rootEl?.querySelector('#wtUnlockOverlay');
  if (!ov) return;
  ov.hidden = !(W.joined && W.autoplayBlocked && W.state.playing && W.state.current);
}

function renderSettingsPopover() {
  const pop = rootEl?.querySelector('#wtSettingsPop');
  if (!pop) return;
  pop.hidden = !W.settingsOpen;
  if (!W.settingsOpen) return;
  const st = W.state;
  const rateOpts = WATCH_RATES.map((r) => `<option value="${r}" ${Number(st.playbackRate) === r ? 'selected' : ''}>${r === 1 ? 'Normal (1×)' : `${r}×`}</option>`).join('');
  const qualOpts = QUALITY_OPTS.map((q) => `<option value="${q.id}" ${W.localQuality === q.id ? 'selected' : ''}>${esc(q.label)}</option>`).join('');
  const curUrl = st.current?.url || '';
  const html = `
    <div class="wt-set-head">
      <strong>YouTube-Einstellungen</strong>
      <button type="button" class="btn wt-icon-btn" data-wt="toggle-settings" aria-label="Schließen">${icon('close', 'w-3.5 h-3.5')}</button>
    </div>
    <label class="wt-set-row">
      <span>Wiederholen ${W.canControl ? '(alle)' : ''}</span>
      <select class="inp" data-wt="set-repeat" ${W.canControl ? '' : 'disabled'}>
        <option value="off" ${st.repeatMode === 'off' ? 'selected' : ''}>Aus</option>
        <option value="one" ${st.repeatMode === 'one' ? 'selected' : ''}>Aktuelles Video</option>
        <option value="queue" ${st.repeatMode === 'queue' ? 'selected' : ''}>Merkliste</option>
      </select>
    </label>
    <label class="wt-set-row">
      <span>Geschwindigkeit ${W.canControl ? '(alle)' : ''}</span>
      <select class="inp" data-wt="set-rate" ${W.canControl ? '' : 'disabled'}>${rateOpts}</select>
    </label>
    <label class="wt-set-check">
      <input type="checkbox" data-wt="set-autoplay" ${st.autoplayQueue ? 'checked' : ''} ${W.canControl ? '' : 'disabled'}>
      <span>Nächstes aus Merkliste automatisch abspielen</span>
    </label>
    <hr class="wt-set-sep">
    <label class="wt-set-check">
      <input type="checkbox" data-wt="set-cc" ${W.localCc ? 'checked' : ''}>
      <span>Untertitel anzeigen (lokal)</span>
    </label>
    <label class="wt-set-row">
      <span>Qualität (lokal)</span>
      <select class="inp" data-wt="set-quality">${qualOpts}</select>
    </label>
    <div class="wt-set-acts">
      ${curUrl ? `<a class="btn" href="${esc(curUrl)}" target="_blank" rel="noopener noreferrer">${icon('externalLink', 'w-3.5 h-3.5')} YouTube</a>` : ''}
      ${W.ytConsent ? `<button type="button" class="btn" data-wt="yt-revoke" title="YouTube-Player entladen und 2-Klick-Schutz wieder aktivieren">${icon('shield', 'w-3.5 h-3.5')} YouTube entladen</button>` : ''}
      ${W.canControl && st.current ? `<button type="button" class="btn btn-reset" data-wt="stop-track">${W.armRemoveTrack ? `${icon('alertTriangle', 'w-3.5 h-3.5')} Wirklich entfernen? (2/2)` : `${icon('trash', 'w-3.5 h-3.5')} Video entfernen`}</button>` : ''}
    </div>`;
  if (pop.dataset.sig !== html) {
    pop.dataset.sig = html;
    pop.innerHTML = html;
  }
}

function renderQueuePanel() {
  const list = Array.isArray(W.state.queue) ? W.state.queue : [];
  const addBox = W.canControl
    ? `<div class="wt-panel-head">
        <strong>Vorgemerkte Videos (${list.length})</strong>
        <div class="wt-panel-head-acts">
          <button type="button" class="btn btn-pri" data-wt="toggle-add-queue">${W.addQueueOpen ? 'Abbrechen' : '+ Hinzufügen'}</button>
          ${list.length ? `<button type="button" class="btn btn-reset" data-wt="clear-queue">${W.armClearQueue ? 'Wirklich leeren?' : 'Leeren'}</button>` : ''}
        </div>
      </div>
      ${W.addQueueOpen ? `<form class="wt-edit-card" data-wt="queue-add-form">
        <input class="inp" name="url" placeholder="YouTube-Link oder Video-ID*" required>
        <input class="inp" name="title" placeholder="Eigener Titel (optional – sonst automatisch)" maxlength="140">
        <input class="inp" name="note" placeholder="Notiz / Szene (optional, z.B. Taverne, Bosskampf)" maxlength="180">
        <div class="wt-edit-acts"><button type="submit" class="btn btn-pri">Vormerken</button><button type="button" class="btn" data-wt="toggle-add-queue">Abbrechen</button></div>
      </form>` : ''}`
    : `<div class="wt-panel-head"><strong>Vorgemerkte Videos (${list.length})</strong><span class="map-note">Ansicht</span></div>`;

  const rows = list.map((item, idx) => {
    if (W.canControl && W.editQueueId === item.id) {
      return `<form class="wt-edit-card" data-wt="queue-edit-form" data-id="${esc(item.id)}">
        <input class="inp" name="title" value="${esc(item.title)}" placeholder="Titel" maxlength="140" required>
        <input class="inp" name="url" value="${esc(item.url)}" placeholder="YouTube-Link" required>
        <input class="inp" name="note" value="${esc(item.note || '')}" placeholder="Notiz (optional)" maxlength="180">
        <div class="wt-edit-acts">
          <button type="submit" class="btn btn-pri">Speichern</button>
          <button type="button" class="btn" data-wt="queue-edit-cancel">Abbrechen</button>
        </div>
      </form>`;
    }
    const acts = W.canControl
      ? `<div class="wt-item-acts">
          <button type="button" class="btn btn-pri wt-mini-btn" data-wt="queue-play" data-id="${esc(item.id)}" title="Jetzt abspielen" aria-label="Jetzt abspielen">${icon('play', 'w-3 h-3')}</button>
          <button type="button" class="btn wt-mini-btn" data-wt="queue-move" data-id="${esc(item.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Nach oben" aria-label="Nach oben">${icon('arrowUp', 'w-3 h-3')}</button>
          <button type="button" class="btn wt-mini-btn" data-wt="queue-move" data-id="${esc(item.id)}" data-dir="1" ${idx === list.length - 1 ? 'disabled' : ''} title="Nach unten" aria-label="Nach unten">${icon('arrowDown', 'w-3 h-3')}</button>
          <button type="button" class="btn wt-mini-btn" data-wt="queue-edit" data-id="${esc(item.id)}" title="Bearbeiten" aria-label="Bearbeiten">${icon('edit', 'w-3 h-3')}</button>
          <button type="button" class="btn btn-reset wt-mini-btn" data-wt="queue-del" data-id="${esc(item.id)}" title="Entfernen" aria-label="Entfernen">${icon('trash', 'w-3 h-3')}</button>
        </div>`
      : '';
    return `<article class="wt-item">
      ${renderThumbHtml(item.videoId, 'wt-thumb')}
      <div class="wt-item-info">
        <strong title="${esc(item.title)}">${esc(item.title)}</strong>
        ${item.note ? `<p class="wt-item-note">${esc(item.note)}</p>` : ''}
        <small class="map-note">von ${esc(item.addedBy || 'Spieler')}</small>
      </div>
      ${acts}
    </article>`;
  }).join('');

  return `${addBox}<div class="wt-list">${rows || '<p class="map-note wt-list-empty">Noch keine vorgemerkten Videos.</p>'}</div>`;
}

function renderHistoryPanel() {
  const list = Array.isArray(W.state.history) ? W.state.history : [];
  const headActs = W.isGm
    ? `<div class="wt-panel-head-acts">
        <button type="button" class="btn" data-wt="toggle-add-history">${W.addHistoryOpen ? 'Abbrechen' : '+ Eintrag'}</button>
        ${list.length ? `<button type="button" class="btn btn-reset" data-wt="clear-history">${W.armClearHistory ? 'Wirklich leeren?' : 'Leeren'}</button>` : ''}
      </div>`
    : '';
  const addForm = W.isGm && W.addHistoryOpen
    ? `<form class="wt-edit-card" data-wt="history-add-form">
        <input class="inp" name="url" placeholder="YouTube-Link oder Video-ID*" required>
        <input class="inp" name="title" placeholder="Titel (optional – sonst automatisch)" maxlength="140">
        <input class="inp" name="note" placeholder="Notiz (optional)" maxlength="180">
        <div class="wt-edit-acts"><button type="submit" class="btn btn-pri">Zur Historie hinzufügen</button><button type="button" class="btn" data-wt="toggle-add-history">Abbrechen</button></div>
      </form>`
    : '';

  const rows = list.map((item, idx) => {
    if (W.isGm && W.editHistoryId === item.id) {
      return `<form class="wt-edit-card" data-wt="history-edit-form" data-id="${esc(item.id)}">
        <input class="inp" name="title" value="${esc(item.title)}" placeholder="Titel" maxlength="140" required>
        <input class="inp" name="url" value="${esc(item.url)}" placeholder="YouTube-Link" required>
        <input class="inp" name="note" value="${esc(item.note || '')}" placeholder="Notiz (optional)" maxlength="180">
        <div class="wt-edit-acts">
          <button type="submit" class="btn btn-pri">Speichern</button>
          <button type="button" class="btn" data-wt="history-edit-cancel">Abbrechen</button>
        </div>
      </form>`;
    }
    const ctrlBtns = W.canControl
      ? `<button type="button" class="btn btn-pri wt-mini-btn" data-wt="history-play" data-id="${esc(item.id)}" title="Erneut abspielen" aria-label="Erneut abspielen">${icon('play', 'w-3 h-3')}</button>
         <button type="button" class="btn wt-mini-btn" data-wt="history-queue" data-id="${esc(item.id)}" title="Auf Merkliste setzen" aria-label="Auf Merkliste setzen">${icon('list', 'w-3 h-3')}</button>`
      : '';
    const gmBtns = W.isGm
      ? `<button type="button" class="btn wt-mini-btn" data-wt="history-move" data-id="${esc(item.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Nach oben" aria-label="Nach oben">${icon('arrowUp', 'w-3 h-3')}</button>
         <button type="button" class="btn wt-mini-btn" data-wt="history-move" data-id="${esc(item.id)}" data-dir="1" ${idx === list.length - 1 ? 'disabled' : ''} title="Nach unten" aria-label="Nach unten">${icon('arrowDown', 'w-3 h-3')}</button>
         <button type="button" class="btn wt-mini-btn" data-wt="history-edit" data-id="${esc(item.id)}" title="Eintrag bearbeiten (Spielleitung)" aria-label="Eintrag bearbeiten">${icon('edit', 'w-3 h-3')}</button>
         <button type="button" class="btn btn-reset wt-mini-btn" data-wt="history-del" data-id="${esc(item.id)}" title="Aus Historie entfernen" aria-label="Aus Historie entfernen">${icon('trash', 'w-3 h-3')}</button>`
      : '';
    const when = fmtTimeStamp(item.playedAt);
    return `<article class="wt-item">
      ${renderThumbHtml(item.videoId, 'wt-thumb')}
      <div class="wt-item-info">
        <strong title="${esc(item.title)}">${esc(item.title)}</strong>
        ${item.note ? `<p class="wt-item-note">${esc(item.note)}</p>` : ''}
        <small class="map-note">${esc(item.playedBy || 'Spieler')}${when ? ' · ' + esc(when) : ''}</small>
      </div>
      ${(ctrlBtns || gmBtns) ? `<div class="wt-item-acts">${ctrlBtns}${gmBtns}</div>` : ''}
    </article>`;
  }).join('');

  return `<div class="wt-panel-head"><strong>Abspielhistorie (${list.length})</strong>${headActs}</div>
    ${W.isGm ? '<p class="map-note">Als Spielleitung kannst du Einträge der Historie bearbeiten, sortieren oder löschen.</p>' : ''}
    ${addForm}
    <div class="wt-list">${rows || '<p class="map-note wt-list-empty">Noch keine Videos abgespielt.</p>'}</div>`;
}

function buildPermsHtml() {
  const players = Array.isArray(ctx?.getPlayers?.()) ? ctx.getPlayers() : [];
  const allowedSet = new Set((W.state.allowedUsers || []).map(low));
  const listeners = Array.isArray(W.state.listeners) ? W.state.listeners : [];
  const checks = players.length
    ? players.map((u) => {
        const key = low(u);
        const on = W.state.allowAllPlayers || allowedSet.has(key);
        return `<label class="map-check wt-perm-row"><input type="checkbox" data-wt="perm-user" data-user="${esc(key)}" ${on ? 'checked' : ''} ${W.state.allowAllPlayers ? 'disabled' : ''}><span>${esc(u)}</span></label>`;
      }).join('')
    : '<p class="map-note">Keine Spieler in dieser Kampagne eingetragen.</p>';
  const listenerChips = listeners.length
    ? listeners.map((l) => `<span class="wt-listener-chip">${icon('headphones', 'w-3 h-3')} ${esc(l.user)}</span>`).join('')
    : '<span class="map-note">Derzeit niemand aktiv im Stream.</span>';
  return `<div class="wt-perms-box">
    <div class="wt-panel-head"><strong>Steuerungsrechte</strong></div>
    <p class="map-note">Spielleitung und Admin dürfen immer YouTube-Videos starten, pausieren und Listen bearbeiten. Wähle hier aus, welche Spieler ebenfalls Videos hinzufügen &amp; steuern dürfen:</p>
    <label class="map-check wt-perm-all"><input type="checkbox" data-wt="perm-all" ${W.state.allowAllPlayers ? 'checked' : ''}><span><strong>Alle Kampagnenspieler erlauben</strong></span></label>
    <div class="wt-perm-list">${checks}</div>
    <div class="wt-perm-listeners">
      <strong class="wt-sub-h">Aktive Teilnehmer (${listeners.length})</strong>
      <div class="wt-listener-chips">${listenerChips}</div>
    </div>
  </div>`;
}

function renderPanelRegion() {
  const panel = rootEl?.querySelector('#wtPanelRegion');
  if (!panel) return;
  if (W.winTab === 'player') {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const active = document.activeElement;
  if (active && panel.contains(active) && active.matches('input,textarea,select')) return;
  let html = '';
  if (W.winTab === 'queue') html = renderQueuePanel();
  else if (W.winTab === 'history') html = renderHistoryPanel();
  else if (W.winTab === 'perms' && W.isGm) html = buildPermsHtml();
  else {
    W.winTab = 'player';
    panel.hidden = true;
    return;
  }
  if (panel.dataset.sig !== html) {
    const prevScroll = panel.scrollTop;
    panel.dataset.sig = html;
    panel.innerHTML = html;
    panel.scrollTop = prevScroll;
  }
}

function renderMini() {
  if (!miniEl) return;
  const showMini = W.joined && !W.winOpen;
  miniEl.hidden = !showMini;
  if (!showMini) return;
  const cur = W.state.current;
  const title = cur ? cur.title : 'Stream aktiv';
  const effectiveVol = W.localMuted ? 0 : W.localVol;
  const volIco = volIconHtml(W.localMuted, W.localVol);
  const html = `
    <span class="wt-mini-dot ${W.state.playing ? 'live' : ''}" aria-hidden="true"></span>
    <button type="button" class="wt-mini-title" data-wt="open-win" title="Stream-Fenster wieder öffnen">${esc(title)}</button>
    ${W.autoplayBlocked && W.state.playing ? `<button type="button" class="btn btn-pri wt-mini-btn" data-wt="unlock-autoplay" title="Ton aktivieren">${icon('volumeOn', 'w-3.5 h-3.5')} Start</button>` : ''}
    ${W.canControl && cur ? `<button type="button" class="btn wt-mini-btn" data-wt="toggle-play" title="${W.state.playing ? 'Für alle pausieren' : 'Für alle abspielen'}">${icon(W.state.playing ? 'pause' : 'play', 'w-3 h-3')}</button>` : ''}
    <button type="button" class="btn wt-mini-btn" data-wt="mute" data-wt-vol-ico title="Stummschalten">${volIco}</button>
    <input type="range" class="wt-mini-vol" min="0" max="100" step="1" value="${effectiveVol}" data-wt-vol-range aria-label="Eigene Lautstärke">
    <button type="button" class="btn btn-pri wt-mini-btn" data-wt="open-win" title="Video-Fenster öffnen" aria-label="Video-Fenster öffnen">${icon('tv', 'w-3.5 h-3.5')}</button>
    <button type="button" class="btn btn-reset wt-mini-btn" data-wt="leave" title="Stream verlassen &amp; Ton stoppen" aria-label="Stream verlassen">${icon('close', 'w-3.5 h-3.5')}</button>`;
  if (miniEl.dataset.sig !== html) {
    miniEl.dataset.sig = html;
    miniEl.innerHTML = html;
  }
}

function renderWatchChrome() {
  if (!rootEl) return;
  applyWindowVisibility();
  renderHead();
  renderSearchBar();
  renderTabsBar();
  renderPlayerRegion();
  renderPanelRegion();
  renderMini();
}

export function watchSideHtml() {
  const st = W.state;
  const cur = st.current;
  const listeners = Array.isArray(st.listeners) ? st.listeners : [];
  const effectiveVol = W.localMuted ? 0 : W.localVol;
  const volIco = volIconHtml(W.localMuted, W.localVol);
  const statusCard = W.joined
    ? `<div class="wt-side-card joined">
        <div class="wt-side-status">
          <span class="wt-pill live">● Verbunden</span>
          <span class="map-note">${!W.ytConsent ? '2-Klick-Schutz aktiv (YouTube noch nicht geladen)' : (W.winOpen ? 'Fenster geöffnet' : 'Ton läuft im Hintergrund')}</span>
        </div>
        <div class="wt-side-acts">
          ${!W.ytConsent
            ? `<button type="button" class="btn btn-pri" data-map="watch-consent">${icon('play', 'w-3.5 h-3.5')}YouTube-Inhalte für diese Sitzung laden</button>`
            : (W.winOpen
              ? `<button type="button" class="btn" data-map="watch-close-win">${icon('chevronDown', 'w-3.5 h-3.5')}Fenster schließen (Ton bleibt)</button>`
              : `<button type="button" class="btn btn-pri" data-map="watch-open-win">${icon('tv', 'w-3.5 h-3.5')}Video-Fenster öffnen</button>`)}
          <button type="button" class="btn btn-reset" data-map="watch-leave">${icon('logout', 'w-3.5 h-3.5')}Stream verlassen</button>
        </div>
      </div>`
    : `<div class="wt-side-card">
        <div class="wt-side-status">
          <span class="wt-pill ${cur && st.playing ? 'live' : 'idle'}">${cur && st.playing ? '● Stream läuft' : 'Stream'}</span>
          <span class="map-note inline-flex items-center gap-1">${icon('users', 'w-3.5 h-3.5')}${listeners.length} aktiv</span>
        </div>
        <p class="map-note">Schau &amp; hör synchronisierte YouTube-Videos gemeinsam mit der Gruppe. <strong>2-Klick-Datenschutz:</strong> YouTube-Player &amp; Vorschaubilder werden erst nach deiner Bestätigung geladen.</p>
        <button type="button" class="btn btn-pri wt-join-btn" data-map="watch-join">${icon('play', 'w-3.5 h-3.5')}Stream öffnen</button>
      </div>`;

  const nowCard = cur
    ? `<div class="wt-side-now">
        ${renderThumbHtml(cur.videoId, 'wt-side-thumb')}
        <div class="wt-side-now-info">
          <strong title="${esc(cur.title)}">${esc(cur.title)}</strong>
          <small class="map-note inline-flex items-center gap-1">${icon(st.playing ? 'play' : 'pause', 'w-3 h-3')}${st.playing ? 'Läuft' : 'Pausiert'} · von ${esc(cur.addedBy || 'Spieler')}</small>
        </div>
        ${W.joined && W.ytConsent && W.canControl ? `<button type="button" class="btn wt-mini-btn" data-map="watch-toggle-play" title="${st.playing ? 'Pausieren' : 'Abspielen'}" aria-label="${st.playing ? 'Pausieren' : 'Abspielen'}">${icon(st.playing ? 'pause' : 'play', 'w-3 h-3')}</button>` : ''}
      </div>`
    : `<p class="map-note">Aktuell läuft kein Video im Kampagnen-Stream.</p>`;

  const volCard = `<div class="wt-side-vol">
    <span class="map-note">Eigene Lautstärke</span>
    <div class="wt-side-vol-row">
      <button type="button" class="btn wt-mini-btn" data-map="watch-mute" data-wt-vol-ico aria-label="Stummschalten">${volIco}</button>
      <input type="range" class="wt-vol-slider" min="0" max="100" step="1" value="${effectiveVol}" data-map="watch-vol" data-wt-vol-range aria-label="Eigene Lautstärke">
      <span class="wt-vol-pct" data-wt-vol-pct>${effectiveVol}%</span>
    </div>
  </div>`;

  const quickTabs = W.joined
    ? `<div class="wt-side-quick">
        <button type="button" class="btn" data-map="watch-open-tab" data-tab="queue">${icon('list', 'w-3.5 h-3.5')}Merkliste (${(st.queue || []).length})</button>
        <button type="button" class="btn" data-map="watch-open-tab" data-tab="history">${icon('clock', 'w-3.5 h-3.5')}Historie (${(st.history || []).length})</button>
      </div>`
    : '';

  const listenerHtml = `<div class="wt-side-sec">
    <strong>Im Stream anwesend (${listeners.length})</strong>
    <div class="wt-listener-chips">${listeners.length ? listeners.map((l) => `<span class="wt-listener-chip">${icon('headphones', 'w-3 h-3')} ${esc(l.user)}</span>`).join('') : '<span class="map-note">Niemand verbunden.</span>'}</div>
  </div>`;

  const gmPermsHtml = W.isGm
    ? `<details class="map-fold wt-side-perms">
        <summary class="inline-flex items-center gap-1.5">${icon('shield', 'w-3.5 h-3.5')}Erlaubte Spieler (${st.allowAllPlayers ? 'Alle' : (st.allowedUsers || []).length})</summary>
        ${buildPermsHtml()}
      </details>`
    : `<p class="map-note inline-flex items-center gap-1.5">${icon(W.canControl ? 'check' : 'lock', 'w-3.5 h-3.5')}<span>${W.canControl ? 'Du darfst Videos hinzufügen und die Wiedergabe steuern.' : 'Nur Spielleitung &amp; freigegebene Spieler können Videos steuern.'}</span></p>`;

  return `<div class="wt-side">${statusCard}${nowCard}${volCard}${quickTabs}${listenerHtml}${gmPermsHtml}</div>`;
}

export function handleWatchSideAction(act, btn) {
  if (act === 'watch-join') { joinWatch({ openWindow: true }); return true; }
  if (act === 'watch-consent') { grantYoutubeConsent(); return true; }
  if (act === 'watch-leave') { leaveWatch(); return true; }
  if (act === 'watch-open-win') { openWatchWindow('player'); return true; }
  if (act === 'watch-close-win') { closeWatchWindowKeepAudio(); return true; }
  if (act === 'watch-open-tab') { openWatchWindow(btn?.dataset?.tab || 'player'); return true; }
  if (act === 'watch-mute') { toggleLocalMute(); return true; }
  if (act === 'watch-toggle-play') { toggleSyncedPlayPause(); return true; }
  return false;
}

export function handleWatchSideInput(target) {
  if (!target) return false;
  if (target.dataset?.map === 'watch-vol') {
    setLocalVolume(target.value);
    return true;
  }
  if (target.dataset?.wt === 'perm-all') {
    handlePermAllToggle(Boolean(target.checked));
    return true;
  }
  if (target.dataset?.wt === 'perm-user') {
    handlePermUserToggle(String(target.dataset.user || ''), Boolean(target.checked));
    return true;
  }
  return false;
}

async function toggleSyncedPlayPause() {
  if (!W.canControl || !W.state.current) return;
  const willPlay = !W.state.playing;
  const pos = safeCurrentTime();
  // Sofort lokal reagieren für direktes Feedback
  applyingRemoteUntil = Date.now() + 900;
  try {
    if (willPlay) ytPlayer?.playVideo?.();
    else ytPlayer?.pauseVideo?.();
  } catch {}
  await sendWatchOp({ op: 'control', cmd: willPlay ? 'play' : 'pause', timeSec: pos });
}

async function handlePlayUrlInput(rawInput, { addToQueue = false } = {}) {
  const txt = String(rawInput || '').trim();
  if (!txt) {
    toast('Bitte einen YouTube-Link einfügen.');
    return false;
  }
  const parsed = parseYoutubeInput(txt);
  if (!parsed) {
    const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(txt)}`;
    toast('Kein gültiger YouTube-Link erkannt – YouTube-Suche in neuem Tab öffnen oder Direktlink einfügen.');
    window.open(ytSearchUrl, '_blank', 'noopener,noreferrer');
    return false;
  }
  const op = addToQueue ? 'queueAdd' : 'playUrl';
  const res = await sendWatchOp({ op, url: txt });
  if (res?.ok) {
    toast(addToQueue ? 'Video zur Merkliste hinzugefügt.' : 'Video wird für alle gestartet…');
    return true;
  }
  return false;
}

async function handlePermAllToggle(allowAllPlayers) {
  if (!W.isGm) return;
  await sendWatchOp({ op: 'setPermissions', allowAllPlayers, allowedUsers: W.state.allowedUsers });
}

async function handlePermUserToggle(userKey, enabled) {
  if (!W.isGm || !userKey) return;
  const set = new Set((W.state.allowedUsers || []).map(low));
  if (enabled) set.add(low(userKey));
  else set.delete(low(userKey));
  await sendWatchOp({ op: 'setPermissions', allowedUsers: [...set], allowAllPlayers: false });
}

function toggleFullscreen() {
  const target = rootEl?.querySelector('#wtPlayerRegion') || winEl;
  if (!target) return;
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  } else {
    target.requestFullscreen?.().catch(() => {
      toast('Vollbild wird von diesem Browser für das Fenster nicht unterstützt.');
    });
  }
}

function unlockAutoplayNow() {
  W.autoplayBlocked = false;
  renderUnlockOverlay();
  renderMini();
  if (!ytPlayer || !ytReady) {
    ensureYtPlayer();
    return;
  }
  applyingRemoteUntil = Date.now() + 1000;
  try {
    applyLocalAudioToPlayer();
    ytPlayer.seekTo(expectedTimeSec(), true);
    ytPlayer.playVideo();
  } catch {}
}

function bindRootEvents() {
  if (!rootEl) return;

  rootEl.addEventListener('submit', async (e) => {
    const form = e.target?.closest?.('form[data-wt]');
    if (!form) return;
    e.preventDefault();
    const act = form.dataset.wt;
    if (act === 'play-form') {
      const inp = form.querySelector('#wtUrlInput');
      const ok = await handlePlayUrlInput(inp?.value || '', { addToQueue: false });
      if (ok && inp) inp.value = '';
      return;
    }
    if (act === 'queue-add-form') {
      const fd = new FormData(form);
      const url = String(fd.get('url') || '').trim();
      const title = String(fd.get('title') || '').trim();
      const note = String(fd.get('note') || '').trim();
      if (!parseYoutubeInput(url)) { toast('Bitte einen gültigen YouTube-Link oder eine Video-ID eingeben.'); return; }
      const res = await sendWatchOp({ op: 'queueAdd', url, title, note });
      if (res?.ok) {
        W.addQueueOpen = false;
        renderPanelRegion();
        toast('Video vorgemerkt.');
      }
      return;
    }
    if (act === 'queue-edit-form') {
      const id = String(form.dataset.id || '');
      const fd = new FormData(form);
      const res = await sendWatchOp({
        op: 'queueUpdate',
        id,
        title: String(fd.get('title') || '').trim(),
        url: String(fd.get('url') || '').trim(),
        note: String(fd.get('note') || '').trim()
      });
      if (res?.ok) {
        W.editQueueId = '';
        renderPanelRegion();
        toast('Merklisteneintrag gespeichert.');
      }
      return;
    }
    if (act === 'history-add-form') {
      const fd = new FormData(form);
      const url = String(fd.get('url') || '').trim();
      const title = String(fd.get('title') || '').trim();
      const note = String(fd.get('note') || '').trim();
      if (!parseYoutubeInput(url)) { toast('Bitte einen gültigen YouTube-Link oder eine Video-ID eingeben.'); return; }
      const res = await sendWatchOp({ op: 'historyAdd', url, title, note });
      if (res?.ok) {
        W.addHistoryOpen = false;
        renderPanelRegion();
        toast('Eintrag zur Historie hinzugefügt.');
      }
      return;
    }
    if (act === 'history-edit-form') {
      const id = String(form.dataset.id || '');
      const fd = new FormData(form);
      const res = await sendWatchOp({
        op: 'historyUpdate',
        id,
        title: String(fd.get('title') || '').trim(),
        url: String(fd.get('url') || '').trim(),
        note: String(fd.get('note') || '').trim()
      });
      if (res?.ok) {
        W.editHistoryId = '';
        renderPanelRegion();
        toast('Historieneintrag aktualisiert.');
      }
    }
  });

  rootEl.addEventListener('click', async (e) => {
    const el = e.target?.closest?.('[data-wt]');
    if (!el) return;
    const act = el.dataset.wt;
    if (act === 'win-drag' || act === 'win-resize') return;

    if (act === 'win-close') { closeWatchWindowKeepAudio(); return; }
    if (act === 'open-win') { openWatchWindow(); return; }
    if (act === 'leave') { leaveWatch(); return; }
    if (act === 'yt-consent') { await grantYoutubeConsent(); toast('YouTube-Inhalte für diese Sitzung freigegeben.'); return; }
    if (act === 'yt-revoke') { W.settingsOpen = false; revokeYoutubeConsent(); toast('YouTube-Player entladen (2-Klick-Schutz wieder aktiv).'); return; }
    if (act === 'win-max') { W.winMax = !W.winMax; applyWindowVisibility(); renderHead(); return; }
    if (act === 'win-tab') {
      W.winTab = el.dataset.tab || 'player';
      W.settingsOpen = false;
      W.armClearQueue = false;
      W.armClearHistory = false;
      renderWatchChrome();
      return;
    }
    if (act === 'quick-queue') {
      const inp = rootEl.querySelector('#wtUrlInput');
      const ok = await handlePlayUrlInput(inp?.value || '', { addToQueue: true });
      if (ok && inp) inp.value = '';
      return;
    }
    if (act === 'stage-click') {
      if (W.settingsOpen) { W.settingsOpen = false; renderSettingsPopover(); renderPlayerRegion(); return; }
      if (W.canControl && W.state.current) toggleSyncedPlayPause();
      return;
    }
    if (act === 'unlock-autoplay') { unlockAutoplayNow(); return; }
    if (act === 'toggle-play') { toggleSyncedPlayPause(); return; }
    if (act === 'prev') { if (W.canControl) await sendWatchOp({ op: 'prev' }); return; }
    if (act === 'next') { if (W.canControl) await sendWatchOp({ op: 'next' }); return; }
    if (act === 'cycle-repeat') {
      if (!W.canControl) return;
      const cur = W.state.repeatMode || 'off';
      const next = cur === 'off' ? 'one' : (cur === 'one' ? 'queue' : 'off');
      await sendWatchOp({ op: 'control', cmd: 'repeat', repeatMode: next });
      return;
    }
    if (act === 'mute') { toggleLocalMute(); return; }
    if (act === 'toggle-settings') {
      W.settingsOpen = !W.settingsOpen;
      renderSettingsPopover();
      renderPlayerRegion();
      return;
    }
    if (act === 'fullscreen') { toggleFullscreen(); return; }
    if (act === 'stop-track') {
      if (!W.canControl || !W.state.current) return;
      if (!W.armRemoveTrack) {
        W.armRemoveTrack = true;
        clearTimeout(armRemoveTimer);
        armRemoveTimer = setTimeout(() => {
          if (W.armRemoveTrack) {
            W.armRemoveTrack = false;
            renderPlayerRegion();
          }
        }, 5000);
        renderPlayerRegion();
        return;
      }
      W.armRemoveTrack = false;
      clearTimeout(armRemoveTimer);
      W.settingsOpen = false;
      const res = await sendWatchOp({ op: 'control', cmd: 'stop' });
      if (res?.ok) toast('Aktuelles Video aus dem Player entfernt.');
      return;
    }
    if (act === 'toggle-add-queue') {
      W.addQueueOpen = !W.addQueueOpen;
      W.editQueueId = '';
      renderPanelRegion();
      return;
    }
    if (act === 'clear-queue') {
      if (!W.canControl) return;
      if (!W.armClearQueue) { W.armClearQueue = true; renderPanelRegion(); return; }
      W.armClearQueue = false;
      await sendWatchOp({ op: 'queueClear' });
      return;
    }
    if (act === 'queue-play') { if (W.canControl) await sendWatchOp({ op: 'queuePlay', id: el.dataset.id }); return; }
    if (act === 'queue-move') { if (W.canControl) await sendWatchOp({ op: 'queueMove', id: el.dataset.id, dir: Number(el.dataset.dir) }); return; }
    if (act === 'queue-edit') { W.editQueueId = el.dataset.id || ''; W.addQueueOpen = false; renderPanelRegion(); return; }
    if (act === 'queue-edit-cancel') { W.editQueueId = ''; renderPanelRegion(); return; }
    if (act === 'queue-del') { if (W.canControl) await sendWatchOp({ op: 'queueRemove', id: el.dataset.id }); return; }

    if (act === 'toggle-add-history') {
      W.addHistoryOpen = !W.addHistoryOpen;
      W.editHistoryId = '';
      renderPanelRegion();
      return;
    }
    if (act === 'clear-history') {
      if (!W.isGm) return;
      if (!W.armClearHistory) { W.armClearHistory = true; renderPanelRegion(); return; }
      W.armClearHistory = false;
      await sendWatchOp({ op: 'historyClear' });
      return;
    }
    if (act === 'history-play') { if (W.canControl) await sendWatchOp({ op: 'historyPlay', id: el.dataset.id }); return; }
    if (act === 'history-queue') {
      if (!W.canControl) return;
      const res = await sendWatchOp({ op: 'historyToQueue', id: el.dataset.id });
      if (res?.ok) toast('Auf die Merkliste gesetzt.');
      return;
    }
    if (act === 'history-move') { if (W.isGm) await sendWatchOp({ op: 'historyMove', id: el.dataset.id, dir: Number(el.dataset.dir) }); return; }
    if (act === 'history-edit') { if (W.isGm) { W.editHistoryId = el.dataset.id || ''; W.addHistoryOpen = false; renderPanelRegion(); } return; }
    if (act === 'history-edit-cancel') { W.editHistoryId = ''; renderPanelRegion(); return; }
    if (act === 'history-del') { if (W.isGm) await sendWatchOp({ op: 'historyRemove', id: el.dataset.id }); return; }
  });

  rootEl.addEventListener('dblclick', (e) => {
    if (e.target?.closest?.('[data-wt="win-drag"]') && !isMobileViewport()) {
      W.winMax = !W.winMax;
      applyWindowVisibility();
      renderHead();
      return;
    }
    if (e.target?.closest?.('[data-wt="stage-click"]')) {
      toggleFullscreen();
    }
  });

  rootEl.addEventListener('input', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.matches('[data-wt-vol-range]')) {
      setLocalVolume(t.value);
      return;
    }
    if (t.id === 'wtSeekRange') {
      scrubbing = true;
      scrubValue = Number(t.value) || 0;
      const curEl = rootEl.querySelector('#wtTimeCur');
      if (curEl) curEl.textContent = fmtSec(scrubValue);
    }
  });

  rootEl.addEventListener('change', async (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === 'wtSeekRange') {
      const targetSec = Number(t.value) || 0;
      scrubbing = false;
      if (!W.canControl || !W.state.current) return;
      applyingRemoteUntil = Date.now() + 1200;
      try { ytPlayer?.seekTo?.(targetSec, true); } catch {}
      emitInstantSeek(targetSec);
      await sendWatchOp({ op: 'control', cmd: 'seek', timeSec: targetSec });
      return;
    }
    const act = t.dataset?.wt;
    if (act === 'set-repeat') {
      if (W.canControl) await sendWatchOp({ op: 'control', cmd: 'repeat', repeatMode: t.value });
      return;
    }
    if (act === 'set-rate') {
      if (W.canControl) await sendWatchOp({ op: 'control', cmd: 'rate', playbackRate: Number(t.value) || 1 });
      return;
    }
    if (act === 'set-autoplay') {
      if (W.canControl) await sendWatchOp({ op: 'control', cmd: 'autoplay', autoplayQueue: Boolean(t.checked) });
      return;
    }
    if (act === 'set-cc') {
      W.localCc = Boolean(t.checked);
      mapPref('watch_cc', W.localCc ? '1' : '0');
      applyLocalQualityAndCaptions();
      return;
    }
    if (act === 'set-quality') {
      W.localQuality = QUALITY_OPTS.some((q) => q.id === t.value) ? t.value : 'default';
      mapPref('watch_quality', W.localQuality);
      applyLocalQualityAndCaptions();
      return;
    }
    if (act === 'perm-all') {
      await handlePermAllToggle(Boolean(t.checked));
      return;
    }
    if (act === 'perm-user') {
      await handlePermUserToggle(String(t.dataset.user || ''), Boolean(t.checked));
    }
  });

  // Drag & Resize des schwebenden Fensters (Desktop)
  rootEl.addEventListener('pointerdown', (e) => {
    if (isMobileViewport() || W.winMax || !winEl) return;
    const dragHit = e.target?.closest?.('[data-wt="win-drag"]');
    if (dragHit && e.button === 0) {
      const r = winEl.getBoundingClientRect();
      dragState = { pid: e.pointerId, startX: e.clientX, startY: e.clientY, origX: r.left, origY: r.top };
      winEl.classList.add('wt-dragging');
      try { dragHit.setPointerCapture(e.pointerId); } catch {}
      return;
    }
    const resizeHit = e.target?.closest?.('[data-wt="win-resize"]');
    if (resizeHit && e.button === 0) {
      const r = winEl.getBoundingClientRect();
      resizeState = { pid: e.pointerId, startX: e.clientX, startY: e.clientY, origW: r.width, origH: r.height };
      winEl.classList.add('wt-dragging');
      try { resizeHit.setPointerCapture(e.pointerId); } catch {}
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (dragState && e.pointerId === dragState.pid && winEl) {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = winEl.offsetWidth || 600;
      const x = clamp(Math.round(dragState.origX + dx), 8, Math.max(8, vw - w - 8));
      const y = clamp(Math.round(dragState.origY + dy), 8, Math.max(8, vh - 80));
      W.winPos = { x, y };
      winEl.style.left = `${x}px`;
      winEl.style.top = `${y}px`;
    } else if (resizeState && e.pointerId === resizeState.pid && winEl) {
      const dx = e.clientX - resizeState.startX;
      const dy = e.clientY - resizeState.startY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = clamp(Math.round(resizeState.origW + dx), 360, Math.max(360, vw - 24));
      const h = clamp(Math.round(resizeState.origH + dy), 380, Math.max(380, vh - 24));
      W.winSize = { w, h };
      winEl.style.width = `${w}px`;
      winEl.style.height = `${h}px`;
    }
  });

  const endDragResize = (e) => {
    if (dragState && e.pointerId === dragState.pid) {
      dragState = null;
      winEl?.classList.remove('wt-dragging');
      saveWinGeom();
    }
    if (resizeState && e.pointerId === resizeState.pid) {
      resizeState = null;
      winEl?.classList.remove('wt-dragging');
      saveWinGeom();
    }
  };
  window.addEventListener('pointerup', endDragResize);
  window.addEventListener('pointercancel', endDragResize);
  window.addEventListener('resize', () => {
    if (W.joined && W.winOpen) applyWindowVisibility();
  });
  rootEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (W.settingsOpen) {
      e.preventDefault();
      W.settingsOpen = false;
      renderSettingsPopover();
      renderPlayerRegion();
      return;
    }
    if (W.editQueueId || W.editHistoryId || W.addQueueOpen || W.addHistoryOpen) {
      e.preventDefault();
      W.editQueueId = '';
      W.editHistoryId = '';
      W.addQueueOpen = false;
      W.addHistoryOpen = false;
      renderPanelRegion();
    }
  });
}

export function initWatch(options) {
  ctx = options;
  loadLocalPrefs();
  W.isGm = Boolean(ctx?.canControl?.());
  W.canControl = computeLocalCanControl();
  if (!W.inited) {
    W.inited = true;
    const onUnload = () => { if (W.joined) leaveWatch({ keepalive: true }); };
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && W.joined) {
        sendWatchOp({ op: 'ping', winOpen: Boolean(W.winOpen) }, { silent: true, broadcast: false });
      }
    });
  }
  loadWatchState({ quiet: true });
}

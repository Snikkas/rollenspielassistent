// WebRTC Peer-to-Peer Mesh DataChannels für extrem flüssige Echtzeit-Kartensynchronisation
// (Token-Ziehen, Live-Malen, Lineal & Pings mit ~10–30 ms Latenz ohne ntfy-Rate-Limit).
// Vollständig fehlertolerant: fällt bei strikten Firewalls/NAT automatisch auf SSE & Ephemeral zurück.

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];
const MAX_PEERS = 16;
const ICE_GATHER_TIMEOUT_MS = 750;
const SIGNAL_DEDUPE_TTL_MS = 45000;
const HELLO_THROTTLE_MS = 3500;
const PEER_STALE_MS = 18000;
const MAX_BUFFERED_AMOUNT = 65536;

const state = {
  inited: false,
  enabled: true,
  roomKey: '',
  campId: '',
  mapId: '',
  tabId: '',
  getCampId: null,
  getMapId: null,
  getExpectedPeerCount: null,
  sendSignal: null,
  onPacket: null,
  onStatusChange: null,
  peers: new Map(), // remoteTabId -> PeerEntry
  seenSignals: new Map(), // sigId -> ts
  helloAtByTarget: new Map(), // targetKey -> ts
  maintTimer: 0,
  lastHelloAllAt: 0
};

export function isMapRtcEnabled() {
  return Boolean(state.enabled);
}

export function setMapRtcEnabled(enabled) {
  const next = Boolean(enabled);
  if (state.enabled === next) return state.enabled;
  state.enabled = next;
  if (!next) {
    closeAllPeers(Boolean(state.roomKey));
    state.lastHelloAllAt = 0;
    emitStatus();
    return false;
  }
  if (state.inited && state.roomKey && rtcSupported()) {
    sendHello('', true);
  }
  emitStatus();
  return true;
}

function sigUid() {
  return 'r_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function rtcSupported() {
  return typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function';
}

function pruneSeenSignals(now = Date.now()) {
  if (state.seenSignals.size < 40) return;
  for (const [id, ts] of state.seenSignals.entries()) {
    if (now - ts > SIGNAL_DEDUPE_TTL_MS) state.seenSignals.delete(id);
  }
}

function markSignalSeen(id) {
  if (!id) return false;
  const now = Date.now();
  if (state.seenSignals.has(id)) return false;
  state.seenSignals.set(id, now);
  pruneSeenSignals(now);
  return true;
}

function emitStatus() {
  try {
    state.onStatusChange?.(getRtcStats());
  } catch (e) {}
}

function closePeer(remoteTabId) {
  const entry = state.peers.get(remoteTabId);
  if (!entry) return;
  state.peers.delete(remoteTabId);
  try { if (entry.fast) { entry.fast.onmessage = null; entry.fast.onopen = null; entry.fast.onclose = null; entry.fast.close(); } } catch (e) {}
  try { if (entry.reliable) { entry.reliable.onmessage = null; entry.reliable.onopen = null; entry.reliable.onclose = null; entry.reliable.close(); } } catch (e) {}
  try { if (entry.pc) { entry.pc.ondatachannel = null; entry.pc.onconnectionstatechange = null; entry.pc.oniceconnectionstatechange = null; entry.pc.close(); } } catch (e) {}
  emitStatus();
}

function closeAllPeers(sendBye = false) {
  if (sendBye && state.campId && state.mapId && state.peers.size > 0) {
    postSignal({ to: '', kind: 'bye', sdp: '' });
  }
  for (const rid of [...state.peers.keys()]) {
    closePeer(rid);
  }
  state.helloAtByTarget.clear();
}

function postSignal({ to = '', kind, sdp = '' }) {
  if (!state.sendSignal || !state.campId || !state.mapId || !state.tabId) return;
  const msg = {
    id: sigUid(),
    campId: state.campId,
    mapId: state.mapId,
    from: state.tabId,
    to: String(to || ''),
    kind,
    sdp: String(sdp || '')
  };
  markSignalSeen(msg.id);
  try {
    state.sendSignal(msg);
  } catch (e) {}
}

function waitForIceComplete(pc, timeoutMs = ICE_GATHER_TIMEOUT_MS) {
  return new Promise((resolve) => {
    if (!pc || pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { pc.removeEventListener('icegatheringstatechange', onState); } catch (e) {}
      try { pc.removeEventListener('icecandidate', onCand); } catch (e) {}
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const onCand = (ev) => {
      if (!ev.candidate) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    try {
      pc.addEventListener('icegatheringstatechange', onState);
      pc.addEventListener('icecandidate', onCand);
    } catch (e) {
      finish();
    }
  });
}

function bindChannel(entry, dc, slot) {
  if (!dc) return;
  entry[slot] = dc;
  dc.onopen = () => {
    entry.connectedAt = Date.now();
    entry.lastActivityAt = Date.now();
    emitStatus();
  };
  dc.onclose = () => {
    if (entry[slot] === dc) entry[slot] = null;
    if (!entry.fast && !entry.reliable && entry.pc?.connectionState !== 'connecting') {
      closePeer(entry.remoteTabId);
    } else {
      emitStatus();
    }
  };
  dc.onerror = () => {};
  dc.onmessage = (ev) => {
    entry.lastActivityAt = Date.now();
    if (!ev || typeof ev.data !== 'string' || !state.onPacket) return;
    try {
      const pkt = JSON.parse(ev.data);
      if (pkt && typeof pkt === 'object') {
        state.onPacket(pkt, entry.remoteTabId);
      }
    } catch (e) {}
  };
}

function createPeerEntry(remoteTabId, initiator) {
  if (!state.enabled || !rtcSupported()) return null;
  if (state.peers.size >= MAX_PEERS && !state.peers.has(remoteTabId)) return null;
  closePeer(remoteTabId);
  let pc;
  try {
    pc = new window.RTCPeerConnection({ iceServers: ICE_SERVERS });
  } catch (e) {
    return null;
  }
  const now = Date.now();
  const entry = {
    remoteTabId,
    initiator,
    pc,
    fast: null,
    reliable: null,
    createdAt: now,
    connectedAt: 0,
    lastActivityAt: now
  };
  state.peers.set(remoteTabId, entry);

  pc.onconnectionstatechange = () => {
    if (state.peers.get(remoteTabId) !== entry) return;
    const st = pc.connectionState;
    if (st === 'failed' || st === 'closed') {
      closePeer(remoteTabId);
    } else if (st === 'disconnected') {
      setTimeout(() => {
        if (state.peers.get(remoteTabId) === entry && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed')) {
          closePeer(remoteTabId);
        }
      }, 4000);
    } else if (st === 'connected') {
      entry.lastActivityAt = Date.now();
      emitStatus();
    }
  };

  pc.oniceconnectionstatechange = () => {
    if (state.peers.get(remoteTabId) !== entry) return;
    const ist = pc.iceConnectionState;
    if (ist === 'failed' || ist === 'closed') {
      closePeer(remoteTabId);
    }
  };

  if (initiator) {
    try {
      const fast = pc.createDataChannel('map-fast', { ordered: false, maxRetransmits: 0 });
      bindChannel(entry, fast, 'fast');
      const reliable = pc.createDataChannel('map-rel', { ordered: true });
      bindChannel(entry, reliable, 'reliable');
    } catch (e) {
      closePeer(remoteTabId);
      return null;
    }
  } else {
    pc.ondatachannel = (ev) => {
      if (state.peers.get(remoteTabId) !== entry) return;
      const dc = ev.channel;
      if (!dc) return;
      if (dc.label === 'map-rel') bindChannel(entry, dc, 'reliable');
      else bindChannel(entry, dc, 'fast');
    };
  }
  return entry;
}

async function startOfferTo(remoteTabId) {
  if (!state.enabled || !remoteTabId || remoteTabId === state.tabId) return;
  const existing = state.peers.get(remoteTabId);
  const now = Date.now();
  if (existing) {
    const fastOpen = existing.fast?.readyState === 'open';
    const relOpen = existing.reliable?.readyState === 'open';
    if (fastOpen || relOpen) return;
    if (now - existing.createdAt < 6000) return;
  }
  const entry = createPeerEntry(remoteTabId, true);
  if (!entry) return;
  const roomSnapshot = state.roomKey;
  try {
    const offer = await entry.pc.createOffer();
    if (!state.enabled || state.roomKey !== roomSnapshot || state.peers.get(remoteTabId) !== entry) return;
    await entry.pc.setLocalDescription(offer);
    await waitForIceComplete(entry.pc, ICE_GATHER_TIMEOUT_MS);
    if (!state.enabled || state.roomKey !== roomSnapshot || state.peers.get(remoteTabId) !== entry) return;
    const sdp = entry.pc.localDescription?.sdp || '';
    if (!sdp) {
      closePeer(remoteTabId);
      return;
    }
    postSignal({ to: remoteTabId, kind: 'offer', sdp });
  } catch (e) {
    closePeer(remoteTabId);
  }
}

async function acceptOfferFrom(remoteTabId, sdp) {
  if (!state.enabled || !remoteTabId || remoteTabId === state.tabId || !sdp) return;
  const existing = state.peers.get(remoteTabId);
  if (existing && (existing.fast?.readyState === 'open' || existing.reliable?.readyState === 'open')) {
    // Bereits offene Verbindung: falls der Initiator neu verbindet, sauber ersetzen
    if (existing.initiator && state.tabId < remoteTabId) return;
  }
  const entry = createPeerEntry(remoteTabId, false);
  if (!entry) return;
  const roomSnapshot = state.roomKey;
  try {
    await entry.pc.setRemoteDescription({ type: 'offer', sdp });
    if (!state.enabled || state.roomKey !== roomSnapshot || state.peers.get(remoteTabId) !== entry) return;
    const answer = await entry.pc.createAnswer();
    if (!state.enabled || state.roomKey !== roomSnapshot || state.peers.get(remoteTabId) !== entry) return;
    await entry.pc.setLocalDescription(answer);
    await waitForIceComplete(entry.pc, ICE_GATHER_TIMEOUT_MS);
    if (!state.enabled || state.roomKey !== roomSnapshot || state.peers.get(remoteTabId) !== entry) return;
    const ansSdp = entry.pc.localDescription?.sdp || '';
    if (!ansSdp) {
      closePeer(remoteTabId);
      return;
    }
    postSignal({ to: remoteTabId, kind: 'answer', sdp: ansSdp });
  } catch (e) {
    closePeer(remoteTabId);
  }
}

async function acceptAnswerFrom(remoteTabId, sdp) {
  if (!state.enabled || !remoteTabId || !sdp) return;
  const entry = state.peers.get(remoteTabId);
  if (!entry || !entry.pc) return;
  if (entry.pc.signalingState !== 'have-local-offer') return;
  try {
    await entry.pc.setRemoteDescription({ type: 'answer', sdp });
    entry.lastActivityAt = Date.now();
  } catch (e) {
    closePeer(remoteTabId);
  }
}

function sendHello(to = '', force = false) {
  if (!state.enabled || !rtcSupported() || !state.campId || !state.mapId || !state.tabId) return;
  const now = Date.now();
  const key = to || '*';
  const prev = state.helloAtByTarget.get(key) || 0;
  if (!force && now - prev < HELLO_THROTTLE_MS) return;
  state.helloAtByTarget.set(key, now);
  if (!to) state.lastHelloAllAt = now;
  postSignal({ to, kind: 'hello', sdp: '' });
}

function runMaintenance() {
  if (!state.inited || !state.enabled || !state.roomKey) return;
  const now = Date.now();
  for (const [rid, entry] of [...state.peers.entries()]) {
    const pcState = entry.pc?.connectionState;
    const iceState = entry.pc?.iceConnectionState;
    if (pcState === 'failed' || pcState === 'closed' || iceState === 'failed' || iceState === 'closed') {
      closePeer(rid);
      continue;
    }
    const fastOpen = entry.fast?.readyState === 'open';
    const relOpen = entry.reliable?.readyState === 'open';
    if (!fastOpen && !relOpen && now - entry.createdAt > PEER_STALE_MS) {
      closePeer(rid);
    }
  }
  const expected = Math.max(0, Number(state.getExpectedPeerCount?.() || 0));
  const stats = getRtcStats();
  if (expected > 0 && stats.openPeers < Math.min(expected, MAX_PEERS) && now - state.lastHelloAllAt > 12000) {
    sendHello('', false);
  }
}

export function initMapRtc({ tabId, getCampId, getMapId, getExpectedPeerCount, sendSignal, onPacket, onStatusChange, enabled = true }) {
  state.tabId = String(tabId || '');
  state.getCampId = getCampId;
  state.getMapId = getMapId;
  state.getExpectedPeerCount = getExpectedPeerCount;
  state.sendSignal = sendSignal;
  state.onPacket = onPacket;
  state.onStatusChange = onStatusChange;
  state.enabled = enabled !== false;
  state.inited = true;
  if (state.maintTimer) clearInterval(state.maintTimer);
  state.maintTimer = setInterval(runMaintenance, 6000);
  syncMapRtcRoom();
}

export function syncMapRtcRoom({ forceHello = false } = {}) {
  if (!state.inited) return;
  const campId = String(state.getCampId?.() || '').trim();
  const mapId = String(state.getMapId?.() || '').trim();
  const nextKey = (campId && mapId) ? `${campId}::${mapId}` : '';
  if (nextKey !== state.roomKey) {
    closeAllPeers(Boolean(state.roomKey));
    state.campId = campId;
    state.mapId = mapId;
    state.roomKey = nextKey;
    state.lastHelloAllAt = 0;
    if (state.enabled && nextKey && rtcSupported()) {
      sendHello('', true);
    }
    emitStatus();
    return;
  }
  if (state.enabled && nextKey && rtcSupported() && forceHello) {
    sendHello('', true);
  }
}

export function handleMapRtcSignal(msg) {
  if (!state.inited || !state.enabled || !rtcSupported() || !msg || typeof msg !== 'object') return;
  const campId = String(msg.campId || '').trim();
  const mapId = String(msg.mapId || '').trim();
  if (!campId || !mapId || `${campId}::${mapId}` !== state.roomKey) return;
  const from = String(msg.from || '').trim();
  if (!from || from === state.tabId) return;
  const to = String(msg.to || '').trim();
  if (to && to !== state.tabId) return;
  if (msg.id && !markSignalSeen(String(msg.id))) return;

  const kind = String(msg.kind || '');
  if (kind === 'bye') {
    closePeer(from);
    return;
  }
  if (kind === 'hello') {
    const existing = state.peers.get(from);
    const alreadyOpen = existing && (existing.fast?.readyState === 'open' || existing.reliable?.readyState === 'open');
    if (alreadyOpen) return;
    if (state.tabId < from) {
      startOfferTo(from);
    } else {
      sendHello(from, false);
    }
    return;
  }
  if (kind === 'offer') {
    acceptOfferFrom(from, msg.sdp);
    return;
  }
  if (kind === 'answer') {
    acceptAnswerFrom(from, msg.sdp);
  }
}

export function getRtcStats() {
  let openPeers = 0;
  let fastPeers = 0;
  let reliablePeers = 0;
  for (const entry of state.peers.values()) {
    const f = entry.fast?.readyState === 'open';
    const r = entry.reliable?.readyState === 'open';
    if (f) fastPeers++;
    if (r) reliablePeers++;
    if (f || r) openPeers++;
  }
  const expected = Math.max(0, Number(state.getExpectedPeerCount?.() || 0));
  return {
    supported: rtcSupported(),
    enabled: Boolean(state.enabled),
    openPeers,
    fastPeers,
    reliablePeers,
    totalPeers: state.peers.size,
    expectedPeers: expected,
    allCovered: Boolean(state.enabled) && openPeers > 0 && expected > 0 && openPeers >= expected
  };
}

export function sendRtcPacket(packet, { reliable = false } = {}) {
  const expected = Math.max(0, Number(state.getExpectedPeerCount?.() || 0));
  if (!state.inited || !state.enabled || !state.roomKey || !state.peers.size) {
    return { sentCount: 0, openPeers: 0, allCovered: false };
  }
  let raw;
  try {
    raw = JSON.stringify(packet);
  } catch (e) {
    return { sentCount: 0, openPeers: 0, allCovered: false };
  }
  let sentCount = 0;
  let openPeers = 0;
  for (const entry of state.peers.values()) {
    const primary = reliable ? entry.reliable : entry.fast;
    const secondary = reliable ? entry.fast : entry.reliable;
    const ch = (primary && primary.readyState === 'open')
      ? primary
      : ((secondary && secondary.readyState === 'open') ? secondary : null);
    if (!ch) continue;
    openPeers++;
    if (!reliable && ch.bufferedAmount > MAX_BUFFERED_AMOUNT) continue;
    try {
      ch.send(raw);
      sentCount++;
    } catch (e) {}
  }
  const covered = sentCount > 0 && sentCount === openPeers && expected > 0 && openPeers >= expected;
  return {
    sentCount,
    openPeers,
    allCovered: covered
  };
}

export function destroyMapRtc({ sendBye = true } = {}) {
  if (state.maintTimer) {
    clearInterval(state.maintTimer);
    state.maintTimer = 0;
  }
  closeAllPeers(sendBye);
  state.roomKey = '';
  state.campId = '';
  state.mapId = '';
  state.inited = false;
  state.seenSignals.clear();
}

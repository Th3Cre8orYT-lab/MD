// Two-player online connection. PeerJS handles room discovery; WebRTC carries
// gameplay data. A TURN relay is used when the two home networks cannot connect
// directly (common with carrier-grade/symmetric NAT and restrictive routers).
const PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'copper9surv-', LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let icePromise = null;
async function loadIceServers() {
  if (icePromise) return icePromise;
  icePromise = (async () => {
    // Preferred: Metered's credential-scoped URL, or another endpoint returning
    // a standard WebRTC iceServers JSON array. Do not put a provider secret key here.
    if (window.COPPER9_TURN_URL) {
      const response = await fetch(window.COPPER9_TURN_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error('TURN service returned HTTP ' + response.status);
      const servers = await response.json();
      if (!Array.isArray(servers) || !servers.length) throw new Error('TURN service returned no ICE servers');
      return servers;
    }
    // Credentials are entered by each player in the co-op menu and kept only
    // in that browser's local storage; never publish them in the repository.
    try {
      const saved = JSON.parse(localStorage.getItem('copper9-turn-credentials') || 'null');
      if (saved?.username && saved?.credential) {
        return [
          { urls: 'stun:stun.relay.metered.ca:80' },
          { urls: [
            'turn:global.relay.metered.ca:80',
            'turn:global.relay.metered.ca:80?transport=tcp',
            'turns:global.relay.metered.ca:443?transport=tcp'
          ], username: saved.username, credential: saved.credential }
        ];
      }
    } catch (e) { console.warn('Saved TURN settings could not be read:', e); }
    if (Array.isArray(window.COPPER9_ICE_SERVERS) && window.COPPER9_ICE_SERVERS.length) {
      return window.COPPER9_ICE_SERVERS;
    }
    // STUN-only fallback may work on ordinary home networks, but cannot relay
    // traffic when direct peer-to-peer traversal is blocked.
    return [{ urls: 'stun:stun.l.google.com:19302' }];
  })().catch(error => { icePromise = null; throw error; });
  return icePromise;
}

function peerOptions(iceServers) {
  const custom = window.COPPER9_PEER || {};
  return {
    ...custom,
    config: {
      ...(custom.config || {}),
      iceServers,
      sdpSemantics: 'unified-plan'
    },
    debug: custom.debug ?? 1
  };
}

function loadPeer() {
  if (window.Peer) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEERJS;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('PeerJS library could not load')); };
    document.head.appendChild(s);
  });
}

// A tab keeps the same id across reloads, so the host can tell a returning friend from a stranger.
function tabId() {
  const fresh = Math.random().toString(36).slice(2, 10);
  try { const kept = sessionStorage.getItem('copper9-tab'); if (kept) return kept; sessionStorage.setItem('copper9-tab', fresh); } catch (e) {}
  return fresh;
}

export function createCoop({ onStatus, onOpen, onData, onClose, relay }) {
  let peer = null, conn = null, timer = null, retry = null, room = null;
  const net = { role: null, connected: false };
  const who = tabId();

  // A connection that passes messages through the online service. It looks like a
  // PeerJS connection to the rest of this file, and works when two phones can't connect directly.
  function relayConn(channel, other) {
    const handlers = {}, last = {};
    let heard = Date.now();
    const post = m => channel.send({ type: 'broadcast', event: 'c9', payload: { ...m, from: who, to: other } });
    const beat = setInterval(() => { if (Date.now() - heard > 30000) c.close(); else post({ k: 'p' }); }, 3000);
    const c = {
      who: other, open: false,
      on: (name, fn) => { handlers[name] = fn; },
      send: d => {
        // Positions and world updates go often; space them out so the service keeps up.
        if (d.t === 'me' || d.t === 'world') { if (Date.now() - (last[d.t] || 0) < 140) return; last[d.t] = Date.now(); }
        post({ k: 'd', d });
      },
      opened: () => { c.open = true; handlers.open?.(); },
      receive: m => { heard = Date.now(); if (m.k === 'd') handlers.data?.(m.d); else if (m.k === 'bye') c.close(true); },
      close: quiet => {
        clearInterval(beat);
        if (!c.open) return;
        if (quiet !== true) post({ k: 'bye' });
        c.open = false;
        handlers.close?.();
      }
    };
    return c;
  }

  function openRoom(code, onMessage, onReady) {
    const channel = relay.channel('c9-room-' + code);
    room = channel;
    channel.on('broadcast', { event: 'c9' }, ({ payload: m }) => { if (room === channel && m) onMessage(m, channel); })
      .subscribe(state => { if (state === 'SUBSCRIBED' && room === channel) onReady?.(channel); });
  }

  function hostRelay(code) {
    if (!relay) return;
    openRoom(code, (m, channel) => {
      if (m.k !== 'hi') { if (conn?.receive && conn.who === m.from && m.to === who) conn.receive(m); return; }
      if (conn && conn.who !== m.from && conn.open) return;
      if (conn?.receive && conn.who === m.from && conn.open) return;
      const old = conn;
      conn = null;
      old?.close();
      const c = relayConn(channel, m.from);
      wire(c);
      channel.send({ type: 'broadcast', event: 'c9', payload: { k: 'ok', from: who, to: m.from } });
      c.opened();
    });
  }

  function joinRelay(code) {
    if (net.role !== 'guest' || room) return;
    clearTimeout(timer);
    const p = peer;
    peer = conn = null;
    p?.destroy();
    onStatus('Direct connection blocked. Trying the backup route…');
    let asking = null;
    openRoom(code, m => {
      if (m.to !== who) return;
      if (m.k === 'ok' && !conn) {
        clearInterval(asking);
        const c = relayConn(room, m.from);
        wire(c);
        c.opened();
      } else if (conn?.receive && conn.who === m.from) conn.receive(m);
    }, channel => {
      let tries = 0;
      const ask = () => {
        if (room !== channel || conn) { clearInterval(asking); return; }
        if (++tries > 15) { clearInterval(asking); stop('Could not reach the host. Both refresh the game and try again.'); return; }
        channel.send({ type: 'broadcast', event: 'c9', payload: { k: 'hi', from: who } });
      };
      asking = setInterval(ask, 2000);
      ask();
    });
    timer = setTimeout(() => { if (!net.connected) stop('Could not reach the online service. Check your internet and try again.'); }, 45000);
  }

  function stop(message) {
    clearTimeout(timer);
    clearTimeout(retry);
    net.ready = false;
    const p = peer;
    const c = conn, r = room;
    peer = conn = room = null;
    net.role = null;
    net.connected = false;
    c?.close?.();
    if (r) setTimeout(() => relay.removeChannel(r), 300);
    p?.destroy();
    if (message) onStatus(message);
  }

  function wire(c) {
    conn = c;
    let opened = false;
    c.on('open', () => {
      if (conn !== c) return;
      clearTimeout(timer);
      opened = true;
      net.connected = true;
      onStatus('Connected! Both players are online.');
      onOpen();
    });
    c.on('data', d => { if (conn === c && d && typeof d.t === 'string') onData(d); });
    const lost = () => {
      if (conn !== c) return;
      const role = net.role;
      // Never got through: the two networks can't talk directly, so use the backup route.
      if (!opened && role === 'guest' && relay) { joinRelay(net.code); return; }
      if (!opened) { conn = null; return; }
      conn = null;
      net.connected = false;
      clearTimeout(timer);
      if (role === 'guest') stop('Connection to the host was lost. Check both internet connections and rejoin.');
      else onStatus('Player disconnected. You can host a new room.');
      onClose(role);
    };
    c.on('close', lost);
    c.on('error', lost);
  }

  async function start(role) {
    stop();
    net.role = role;
    onStatus('Preparing online connection…');
    try {
      await Promise.all([loadPeer(), loadIceServers()]);
    } catch (e) {
      stop('Online setup failed: ' + (e?.message || 'check your internet connection'));
      return false;
    }
    if (net.role !== role) return false;
    if (!window.COPPER9_TURN_URL && !window.COPPER9_ICE_SERVERS && !localStorage.getItem('copper9-turn-credentials')) {
      onStatus('Online service ready. Direct connection will be tried; a TURN relay is not configured yet.');
    } else {
      onStatus('Online service ready. TURN relay fallback enabled.');
    }
    return true;
  }

  // `wanted` reopens the same room after a map change; `tries` covers the old one still closing.
  net.host = async (wanted, tries = 0) => {
    if (!await start('host')) return;
    const code = wanted || Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    peer = new window.Peer(PREFIX + code, peerOptions(await loadIceServers()));
    hostRelay(code);
    net.code = code;
    peer.on('open', () => (net.ready = true) && onStatus(`Room code: ${code}. Send this to your friend in the other house, then both start the game.`, code));
    peer.on('connection', c => {
      c.who = c.metadata?.who;
      // The same friend coming back after a reload replaces their old connection.
      if (conn && (!c.who || conn.who !== c.who)) { c.on('open', () => c.close()); return; }
      const old = conn;
      conn = null;
      old?.close();
      wire(c);
    });
    peer.on('error', e => {
      if (e?.type === 'unavailable-id' && wanted && tries > 0) { stop(); retry = setTimeout(() => net.host(wanted, tries - 1), 2500); return; }
      if (!net.ready) stop(e?.type === 'unavailable-id' ? 'That room code is already in use. Host again for a new code.' : 'Could not create the online room. Check your connection and try again.');
    });
  };

  net.join = async (code, tries = 0) => {
    code = code.trim().toUpperCase();
    if (code.length !== 5) { onStatus('Room codes have 5 characters.'); return; }
    if (!await start('guest')) return;
    net.code = code;
    peer = new window.Peer(peerOptions(await loadIceServers()));
    peer.on('open', () => {
      onStatus('Room found. Negotiating connection with the host…');
      wire(peer.connect(PREFIX + code, { serialization: 'json', reliable: true, metadata: { who } }));
      timer = setTimeout(() => { if (!net.connected) relay ? joinRelay(code) : stop('Could not connect to that room.'); }, 10000);
    });
    peer.on('error', e => {
      // The host may still be loading the map: keep knocking for a while.
      if (e?.type === 'peer-unavailable' && tries > 0) { stop(); onStatus('Waiting for the host…'); retry = setTimeout(() => net.join(code, tries - 1), 3000); return; }
      if (room || net.connected) return;
      if (e?.type !== 'peer-unavailable' && relay) { joinRelay(code); return; }
      stop(e?.type === 'peer-unavailable' ? 'No room with that code. Ask the host to create a new room.' : 'Could not connect to the online service. Try again.');
    });
  };

  net.send = data => { if (conn?.open) conn.send(data); };
  net.leave = () => stop('Left co-op.');
  // Tell the other player straight away when this page closes or reloads.
  addEventListener('pagehide', () => stop());
  return net;
}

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

export function createCoop({ onStatus, onOpen, onData, onClose }) {
  let peer = null, conn = null, timer = null, retry = null;
  const net = { role: null, connected: false };

  function stop(message) {
    clearTimeout(timer);
    clearTimeout(retry);
    net.ready = false;
    const p = peer;
    peer = conn = null;
    net.role = null;
    net.connected = false;
    p?.destroy();
    if (message) onStatus(message);
  }

  function wire(c) {
    conn = c;
    c.on('open', () => {
      if (conn !== c) return;
      clearTimeout(timer);
      net.connected = true;
      onStatus('Connected! Both players are online.');
      onOpen();
    });
    c.on('data', d => { if (conn === c && d && typeof d.t === 'string') onData(d); });
    const lost = () => {
      if (conn !== c) return;
      const role = net.role;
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
    net.code = code;
    peer.on('open', () => (net.ready = true) && onStatus(`Room code: ${code}. Send this to your friend in the other house, then both start the game.`, code));
    peer.on('connection', c => { if (conn) c.on('open', () => c.close()); else { wire(c); timer = setTimeout(() => { if (!net.connected) stop('Connection timed out. A TURN relay may be needed on one or both networks.'); }, 30000); } });
    peer.on('error', e => {
      if (e?.type === 'unavailable-id' && wanted && tries > 0) { stop(); retry = setTimeout(() => net.host(wanted, tries - 1), 2500); return; }
      if (!net.connected) stop(e?.type === 'unavailable-id' ? 'That room code is already in use. Host again for a new code.' : 'Could not create the online room. Check your connection and try again.');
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
      wire(peer.connect(PREFIX + code, { serialization: 'json', reliable: true }));
      timer = setTimeout(() => { if (!net.connected) stop('Could not connect to that room. Check the code; if you are in different houses, configure the TURN relay in the project README.'); }, 30000);
    });
    peer.on('error', e => {
      // The host may still be loading the map: keep knocking for a while.
      if (e?.type === 'peer-unavailable' && tries > 0) { stop(); onStatus('Waiting for the host…'); retry = setTimeout(() => net.join(code, tries - 1), 3000); return; }
      if (!net.connected) stop(e?.type === 'peer-unavailable' ? 'No room with that code. Ask the host to create a new room.' : 'Could not connect to the online service. Try again.');
    });
  };

  net.send = data => { if (conn?.open) conn.send(data); };
  net.leave = () => stop('Left co-op.');
  return net;
}

// Two-player connection. PeerJS's free public server introduces the two devices,
// then game data goes directly between them.
const PEERJS = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'copper9surv-', LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function loadPeer() {
  if (window.Peer) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEERJS;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('offline')); };
    document.head.appendChild(s);
  });
}

export function createCoop({ onStatus, onOpen, onData, onClose }) {
  let peer = null, conn = null, timer = null;
  const net = { role: null, connected: false };

  function stop(message) {
    clearTimeout(timer);
    const p = peer;
    peer = conn = null;
    net.role = null;
    net.connected = false;
    p?.destroy();
    if (message) onStatus(message);
  }

  function wire(c) {
    conn = c;
    c.on('open', () => { clearTimeout(timer); net.connected = true; onOpen(); });
    c.on('data', d => { if (conn === c && d && typeof d.t === 'string') onData(d); });
    const lost = () => {
      if (conn !== c) return;
      const role = net.role;
      conn = null;
      net.connected = false;
      if (role === 'guest') stop('Lost the connection to the host.');
      onClose(role);
    };
    c.on('close', lost);
    c.on('error', lost);
    c.on('iceStateChanged', s => { if (s === 'failed' || s === 'disconnected') lost(); });
  }

  async function start(role) {
    stop();
    net.role = role;
    onStatus('Connecting…');
    try { await loadPeer(); } catch (e) { stop('Co-op needs an internet connection.'); return false; }
    return net.role === role;
  }

  net.host = async () => {
    if (!await start('host')) return;
    const code = Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    peer = new window.Peer(PREFIX + code, window.COPPER9_PEER || {});
    peer.on('open', () => onStatus(`Room code: ${code}. Send it to your friend, then start the game.`, code));
    peer.on('connection', c => { if (conn) c.on('open', () => c.close()); else wire(c); });
    peer.on('error', () => { if (!net.connected) stop('Could not open a room. Try again.'); });
  };

  net.join = async code => {
    code = code.trim().toUpperCase();
    if (code.length !== 5) { onStatus('Room codes have 5 characters.'); return; }
    if (!await start('guest')) return;
    peer = new window.Peer(window.COPPER9_PEER || {});
    peer.on('open', () => wire(peer.connect(PREFIX + code, { serialization: 'json' })));
    peer.on('error', e => { if (!net.connected) stop(e.type === 'peer-unavailable' ? 'No room with that code. Check it and try again.' : 'Could not connect. Try again.'); });
    timer = setTimeout(() => stop('No answer. Check the code, or try another network.'), 15000);
  };

  net.send = data => { if (conn?.open) conn.send(data); };
  net.leave = () => stop('Left co-op.');
  return net;
}

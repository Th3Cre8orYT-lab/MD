// Generated sound effects, with optional per-character audio files from assets/manifest.json.
const RECIPES = {
  // [wave, start Hz, end Hz, seconds, volume]
  claw: ['sawtooth', 420, 90, .12, .25], shot: ['square', 880, 180, .14, .18],
  ability: ['sawtooth', 160, 900, .45, .28], special: ['triangle', 700, 120, .4, .35],
  hit: ['square', 240, 80, .08, .2], hurt: ['sawtooth', 150, 55, .25, .35],
  kill: ['square', 320, 40, .35, .25], pickup: ['sine', 660, 1320, .15, .25],
  level: ['triangle', 440, 1760, .5, .3], warn: ['square', 520, 520, .18, .15],
  slam: ['sine', 110, 28, .5, .8], step: ['triangle', 120, 60, .05, .12]
};
export function createSfx(getVolume, files) {
  let ctx = null;
  const wake = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx ||= new AC();
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
  };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, wake, true);
  return function play(name, character) {
    const volume = getVolume();
    if (volume <= 0) return;
    const file = files[character]?.[name];
    if (file) { const a = new Audio('assets/' + file); a.volume = volume; a.play().catch(() => {}); return; }
    if (!ctx || ctx.state !== 'running' || !RECIPES[name]) return;
    const [type, from, to, len, level] = RECIPES[name], t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(level * volume, t);
    g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + len);
  };
}

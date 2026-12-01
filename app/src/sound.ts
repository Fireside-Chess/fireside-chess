// Sound sync (motion-spec.md): buffers decoded at load, cues scheduled ahead on the audio clock.
import type { Cue } from './motion.ts';

const urls = import.meta.glob('../../sounds/mp3/*.mp3', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const groups: Record<string, string[]> = {
  pickup: ['pickup_01', 'pickup_02', 'pickup_03'],
  place: ['place_01', 'place_02', 'place_03', 'place_04', 'place_05', 'place_06', 'place_07', 'place_08'],
  slide: ['slide_01', 'slide_02', 'slide_03'],
  capture: ['capture_01', 'capture_02', 'capture_03', 'capture_04'],
  check: ['check_01', 'check_02'],
  clock: ['clock_tap_01', 'clock_tap_02', 'clock_tap_03'],
  tap: ['clock_tap_01', 'clock_tap_02', 'clock_tap_03'],
  win: ['game_end_01'], draw: ['game_end_02'],
  click: ['brass_click_01', 'brass_click_02'], paper: ['paper_01', 'paper_02', 'paper_03'], nib: ['nib_01', 'nib_02', 'nib_03'],
};

const ctx = new AudioContext();
const buf: Record<string, AudioBuffer> = {};
const last: Record<string, string> = {};
const live: AudioBufferSourceNode[] = [];
let checks = 0;
export const audio = { muted: false, volume: 0.9, room: 0.5, roomOn: false };
const nameOf = (path: string) => path.split('/').pop()!.replace('.mp3', '');

export async function loadSounds() {
  await Promise.all(Object.entries(urls).filter(([p]) => !nameOf(p).startsWith('room_')).map(async ([path, url]) => {
    const name = nameOf(path);
    buf[name] = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
  }));
}
// iOS needs the context resumed from a touch.
export const unlockAudio = () => { if (ctx.state !== 'running') ctx.resume(); };
export const resetGameSounds = () => { checks = 0; };

function pick(kind: string, len?: number) {
  const g = groups[kind];
  if (kind === 'check') return g[Math.min(checks++, 1)];
  if (kind === 'slide' && len) { // the clip closest to the slide's length
    return g.reduce((a, b) => Math.abs(buf[b].duration * 1000 - len) < Math.abs(buf[a].duration * 1000 - len) ? b : a);
  }
  let n = g[Math.floor(Math.random() * g.length)];
  if (g.length > 1) while (n === last[kind]) n = g[Math.floor(Math.random() * g.length)];
  return (last[kind] = n);
}

// Play a cue `delayMs` from now. Heavier pieces sound lower and louder, pawns higher and softer.
export function play(kind: string, delayMs = 0, vol = 1, piece = '', opts: { len?: number; rate?: number } = {}) {
  if (audio.muted || !Object.keys(buf).length) return;
  const name = pick(kind, opts.len);
  if (!buf[name]) return;
  const heavy = piece === 'k' || piece === 'q', light = piece === 'p';
  const db = (Math.random() * 3 - 1.5) + (heavy ? 1 : light ? -1 : 0);
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buf[name];
  src.playbackRate.value = (opts.rate ?? 1) * (1 + (Math.random() * 0.06 - 0.03)) * (heavy ? 0.96 : light ? 1.03 : 1);
  const t = ctx.currentTime + Math.max(0, delayMs / 1000 - (ctx.outputLatency || 0));
  const g = audio.volume * vol * 10 ** (db / 20);
  gain.gain.setValueAtTime(g, t);
  if (kind === 'slide' && opts.len) { // fade out over 60 ms at contact
    gain.gain.setValueAtTime(g, t + opts.len / 1000 - 0.06);
    gain.gain.linearRampToValueAtTime(0.0001, t + opts.len / 1000);
  }
  src.connect(gain).connect(ctx.destination);
  src.start(t);
  if (kind === 'win' || kind === 'draw') { duck = 0.5; updateRoom(); setTimeout(() => { duck = 1; updateRoom(); }, delayMs + 4000); }
  live.push(src);
  src.onended = () => live.splice(live.indexOf(src), 1);
  while (live.length > 6) live.shift()!.stop(); // at most 6 at once
}

export const playCues = (cues: Cue[]) => cues.forEach((c) => {
  play(c.kind, c.at, c.vol, c.piece, { len: c.len });
  if ((c.kind === 'place' || c.kind === 'capture') && c.vol >= 0.6) setTimeout(() => buzz(c.kind === 'capture' ? 20 : 10), c.at);
});

// ---- The room: fire and rain loops on their own knob, decoded only once the room is first turned on.
// Silent while the app is hidden or muted; ducked 6 dB for 4 s at game end (ui-kit sound table).
const roomGain = ctx.createGain();
roomGain.gain.value = 0; roomGain.connect(ctx.destination);
let roomStarted: Promise<unknown> | null = null, duck = 1;
const startRoom = () => (roomStarted ??= Promise.all(['room_fire', 'room_rain'].map(async (n) => {
  const url = Object.entries(urls).find(([p]) => nameOf(p) === n)![1];
  const b = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
  const src = ctx.createBufferSource();
  src.buffer = b; src.loop = true;
  src.loopStart = 0.03; src.loopEnd = b.duration - 0.03; // steps over any encoder padding; the files loop on their own
  src.connect(roomGain); src.start(0, 0.03);
})));
export function updateRoom() {
  const on = audio.roomOn && !audio.muted && !document.hidden;
  if (on) startRoom().catch((e) => console.error('room', e));
  roomGain.gain.setTargetAtTime(on ? audio.volume * audio.room * duck : 0, ctx.currentTime, 0.4);
}
document.addEventListener('visibilitychange', updateRoom);

// ---- Haptics (ui-kit): 10 ms on place, 20 ms on capture. Android has the vibration API. iPhone Safari has none, but
// flipping a hidden iOS switch control gives a system tick (iOS 18+); it only fires close to a tap.
export const feel = { haptics: true };
const iosTick = (() => {
  const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'checkbox' });
  i.setAttribute('switch', ''); l.append(i); l.style.display = 'none'; l.ariaHidden = 'true'; document.body.append(l);
  return () => l.click();
})();
export function buzz(ms: number) {
  if (!feel.haptics) return;
  if ('vibrate' in navigator) navigator.vibrate(ms); else iosTick();
}

// The study: room and desk from the phone test's High tier (prototypes/3d-plan/phone-test.html), the board and
// Study Set draft 3 modelled in Blender with scanned CC0 veneers, and timeline playback.
// Ported from three r149: legacy light intensities are multiplied by PI and use decay 0 to keep the same look.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { sample, orbitAt, pref, sq as sqVec, type Plan, type Seg, type Vec } from './motion.ts';
import { tokens as TK } from './tokens.ts';

type Color = 'w' | 'b';
type Piece = { holder: T.Group; inner: T.Object3D; type: string; color: Color; sq: string };
export type Target = { to: string; capture: boolean };
export type SceneOpts = {
  canPick: (sq: string) => boolean;
  targets: (sq: string) => Target[];
  onMove: (from: string, to: string, how: { drag?: { x: number; y: number; z: number }; fromY?: number }) => void;
  onPickup: () => void;
  onReturn: (from: string, drag: { x: number; y: number; z: number }) => void;
  onTapOff: () => void; // a tap that misses the board
};

const BOARD_Y = 0.04;        // top of the squares
const PI = Math.PI, L = PI;  // legacy-light factor
const sqName = (x: number, z: number) => {
  const f = Math.round(x + 3.5), r = Math.round(3.5 - z);
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : 'abcdefgh'[f] + (r + 1);
};

export function createScene(host: HTMLElement, opts: SceneOpts) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.84;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap; // soft by default since r180
  host.appendChild(renderer.domElement);
  const el = renderer.domElement;
  const scene = new T.Scene();
  scene.background = new T.Color('#120a06');
  const aniso = renderer.capabilities.getMaxAnisotropy();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // ---- Textures (code-drawn until the scanned veneers of Plan 3) ----
  function woodTex(base: string, grain: string, size: number, lines: number, contrast: number) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = base; g.fillRect(0, 0, size, size);
    for (let i = 0; i < lines; i++) {
      const y0 = rnd() * size, amp = 1 + rnd() * 5, fr = 0.003 + rnd() * 0.012, ph = rnd() * 6.28;
      g.beginPath();
      for (let x = 0; x <= size; x += 6) { const y = y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.3 + ph * 2) * amp * 0.35; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = grain; g.globalAlpha = (0.04 + rnd() * 0.14) * contrast; g.lineWidth = 0.4 + rnd() * 2.4; g.stroke();
    }
    g.globalAlpha = 1;
    const img = g.getImageData(0, 0, size, size), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  // ---- Reflections, lights, room ----
  // Reflections: Poly Haven's CC0 "fireplace" HDRI (night lounge). Its fire already sits at +x, beside our fire light.
  const pm = new T.PMREMGenerator(renderer);
  const envReady = new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}env/fireplace_1k.hdr`).then((t) => {
    scene.environment = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose();
  });
  scene.environmentIntensity = 1;

  const key = new T.SpotLight('#ffcf94', 1.9 * L, 0, 0.42, 1, 0);
  key.position.set(-5.5, 15, 7.5); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  key.shadow.camera.near = 6; key.shadow.camera.far = 40;
  scene.add(key, key.target, new T.HemisphereLight('#ffe6c6', '#1a0f08', 0.16 * L));
  const rim = new T.DirectionalLight('#b7c6ff', 0.25 * L); rim.position.set(5, 7, -11); scene.add(rim);
  // Window light through a mullioned, rain-streaked window (gobo).
  const wc = document.createElement('canvas'); wc.width = wc.height = 512;
  const wg = wc.getContext('2d')!; wg.fillStyle = '#000'; wg.fillRect(0, 0, 512, 512);
  const cols = 3, rows = 4, pad = 40, bar = 24, pw = (512 - pad * 2 - bar * (cols - 1)) / cols, ph = (512 - pad * 2 - bar * (rows - 1)) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = pad + c * (pw + bar), y = pad + r * (ph + bar), gr = wg.createLinearGradient(x, y, x + pw, y + ph);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b9c4d8'); wg.fillStyle = gr; wg.fillRect(x, y, pw, ph);
  }
  wg.globalAlpha = 0.25; wg.strokeStyle = '#000';
  for (let i = 0; i < 90; i++) { const x = rnd() * 512, y = rnd() * 512, l = 10 + rnd() * 30; wg.lineWidth = 1 + rnd() * 2; wg.beginPath(); wg.moveTo(x, y); wg.lineTo(x + 2, y + l); wg.stroke(); }
  const bl = document.createElement('canvas'); bl.width = bl.height = 512;
  const bg2 = bl.getContext('2d')!; bg2.filter = 'blur(3px)'; bg2.drawImage(wc, 0, 0);
  const gobo = new T.CanvasTexture(bl); gobo.colorSpace = T.SRGBColorSpace;
  const win = new T.SpotLight('#b4c6ff', 3.4 * L, 0, 0.5, 0.15, 0);
  win.position.set(-17, 13, -7); win.target.position.set(0.5, 0, 0.5); win.map = gobo;
  win.castShadow = true; win.shadow.mapSize.set(1024, 1024); win.shadow.bias = -0.0004; win.shadow.normalBias = 0.02; win.shadow.camera.near = 8; win.shadow.camera.far = 50;
  scene.add(win, win.target);
  const fire = new T.PointLight('#ff7a2e', 1.6 * L, 0, 0); fire.position.set(13, 1.6, 3.5); scene.add(fire);
  const fireBase = fire.intensity;

  // Desk: mahogany with a green leather inlay and gilt tooling, a stack of books.
  const tableTex = woodTex('#3b150b', '#0a0302', 1024, 560, 1.5); tableTex.repeat.set(3, 3);
  // Desk and leather take their diffuse light from lightmaps baked in Blender (scripts/blender_room.py): soft shadows
  // and bounce light. The live lights still add their reflections (the lacquer's window glare, the leather's sheen).
  // ponytail: the fire's flicker no longer moves on the desk, only in reflections; bake a separate fire map if missed.
  const texLoader = new T.TextureLoader();
  const baked = <M extends T.MeshStandardMaterial>(m: M, name: string) => {
    const t = texLoader.load(`${import.meta.env.BASE_URL}set/${name}_lm.webp`); t.colorSpace = T.SRGBColorSpace;
    m.lightMap = t; m.lightMapIntensity = PI * 6; // the bake's K: the map stores irradiance / pi / K
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse = vec3(0.0);
        reflectedLight.indirectDiffuse = BRDF_Lambert(diffuseColor.rgb) * texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;`);
    };
    return m;
  };
  const table = new T.Mesh(new T.PlaneGeometry(26, 40), baked(new T.MeshPhysicalMaterial({ map: tableTex, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2, color: '#9a7462' }), 'desk'));
  table.rotation.x = -PI / 2; table.position.y = -0.44; table.receiveShadow = true; scene.add(table);
  // Live shadows on the desk's (baked) diffuse from moving and captured pieces only: board and books cast none live.
  const catcher = new T.Mesh(new T.PlaneGeometry(16, 15), new T.ShadowMaterial({ opacity: 0.6 }));
  catcher.rotation.x = -PI / 2; catcher.position.y = -0.435; catcher.receiveShadow = true; scene.add(catcher);
  {
    const lw = 15, ld = 24, lc2 = document.createElement('canvas'); lc2.width = 1024; lc2.height = Math.round(1024 * ld / lw);
    const lx = lc2.getContext('2d')!; lx.fillStyle = '#1f3527'; lx.fillRect(0, 0, lc2.width, lc2.height);
    const im = lx.getImageData(0, 0, lc2.width, lc2.height), dd = im.data;
    for (let i = 0; i < dd.length; i += 4) { const n = (rnd() - 0.5) * 16; dd[i] += n; dd[i + 1] += n * 1.1; dd[i + 2] += n; }
    lx.putImageData(im, 0, 0);
    lx.globalAlpha = 0.08; for (let i = 0; i < 1400; i++) { lx.fillStyle = rnd() > 0.5 ? '#000' : '#6f8f6c'; lx.beginPath(); lx.arc(rnd() * lc2.width, rnd() * lc2.height, 1 + rnd() * 3, 0, 6.3); lx.fill(); }
    lx.globalAlpha = 1;
    const gold = (inset: number, w: number) => { lx.strokeStyle = '#c99a4c'; lx.lineWidth = w; lx.strokeRect(inset, inset, lc2.width - inset * 2, lc2.height - inset * 2); };
    gold(26, 5); gold(40, 2); gold(52, 1.2);
    const ltex = new T.CanvasTexture(lc2); ltex.colorSpace = T.SRGBColorSpace; ltex.anisotropy = aniso;
    const leather = new T.Mesh(new T.PlaneGeometry(lw, ld), baked(new T.MeshStandardMaterial({ map: ltex, roughness: 0.72, metalness: 0.05 }), 'leather'));
    leather.rotation.x = -PI / 2; leather.position.y = -0.437; leather.receiveShadow = true; scene.add(leather);
    const bookCols = ['#5a1a17', '#16324a', '#2c4a2e'];
    let y = -0.44;
    for (const [ci, w, d, h, rot] of [[0, 3.0, 2.2, 0.55, -0.12], [1, 2.8, 2.0, 0.5, 0.2], [2, 2.6, 1.9, 0.45, -0.05]]) {
      const g = new T.Group();
      const cover = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: bookCols[ci], roughness: 0.8 }));
      const pages = new T.Mesh(new T.BoxGeometry(w - 0.12, h - 0.1, d - 0.02), new T.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.9 }));
      pages.position.x = 0.07; cover.receiveShadow = true; g.add(cover, pages);
      g.position.set(-7.4, y + h / 2, -3.8); g.rotation.y = rot; scene.add(g); y += h;
    }
  }

  // ---- Board and Study Set: modelled in Blender (scripts/blender_set.py), packed by scripts/pack-set.mjs ----
  const ktx2 = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  const templates = new Map<string, T.Object3D>();
  const setReady = loader.loadAsync(`${import.meta.env.BASE_URL}set/study-set.glb`).then((g) => {
    g.scene.traverse((o) => {
      const m = o as T.Mesh; if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      // Upright brass collars mirror the room's dark lower half and read as black rings. Satin brass (the approved
      // finish) is less of a mirror: let it take the lamp's light directly, and skip the groove's baked AO.
      const mat = m.material as T.MeshStandardMaterial;
      if (mat.name === 'brass') { mat.vertexColors = false; mat.metalness = 0.65; mat.roughness = 0.42; mat.envMapIntensity = 2; }
    });
    for (const n of ['board_squares_light', 'board_squares_dark', 'board_frame', 'board_inlay']) {
      const b = g.scene.getObjectByName(n)!; b.traverse((o) => { o.castShadow = false; }); scene.add(b); // its shadow is baked
    }
    for (const c of 'wb') for (const t of 'prnbqk') {
      // Keep the node's own transform: meshopt quantization stores the vertex offset and scale there.
      templates.set(c + t, g.scene.getObjectByName(`piece_${c}_${t}`)!);
    }
  });
  { // Engraved coordinates, on both sides of the frame
    const lc = document.createElement('canvas'); lc.width = lc.height = 1024;
    const lg = lc.getContext('2d')!; lg.fillStyle = '#d9b46a'; lg.font = '600 34px Georgia, serif'; lg.textAlign = 'center'; lg.textBaseline = 'middle';
    const u = 1024 / 9.5;
    for (let i = 0; i < 8; i++) {
      const c = (0.75 + i + 0.5) * u;
      lg.fillText('abcdefgh'[i], c, 1024 - 0.36 * u); lg.fillText(String(8 - i), 0.36 * u, c);
      lg.save(); lg.translate(c, 0.36 * u); lg.rotate(PI); lg.fillText('abcdefgh'[i], 0, 0); lg.restore();
      lg.save(); lg.translate(1024 - 0.36 * u, c); lg.rotate(PI); lg.fillText(String(8 - i), 0, 0); lg.restore();
    }
    const lt = new T.CanvasTexture(lc); lt.colorSpace = T.SRGBColorSpace; lt.anisotropy = aniso;
    const labels = new T.Mesh(new T.PlaneGeometry(9.5, 9.5), new T.MeshStandardMaterial({ map: lt, transparent: true, metalness: 0.9, roughness: 0.3, depthWrite: false }));
    labels.rotation.x = -PI / 2; labels.position.y = 0.002; scene.add(labels);
  }

  // ---- Highlights: last move, legal dots and rings, drag pool, check glow ----
  const flat = (geo: T.BufferGeometry, mat: T.Material, y = BOARD_Y + 0.002) => { const m = new T.Mesh(geo, mat); m.rotation.x = -PI / 2; m.position.y = y; m.visible = false; scene.add(m); return m; };
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
  })();
  const glowMat = (color: string) => new T.MeshBasicMaterial({ color, map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
  const lastMat = new T.MeshBasicMaterial({ color: '#ffc24d', transparent: true, opacity: 0, depthWrite: false });
  const last = [0, 1].map(() => flat(new T.PlaneGeometry(0.98, 0.98), lastMat));
  const dotMat = new T.MeshStandardMaterial({ color: '#d9b067', metalness: 1, roughness: 0.3, transparent: true, opacity: 0 });
  const dots = Array.from({ length: 28 }, () => { const m = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.012, 32), dotMat.clone()); m.visible = false; scene.add(m); return m; });
  const rings = Array.from({ length: 16 }, () => flat(new T.RingGeometry(0.4, 0.44, 48), new T.MeshStandardMaterial({ color: '#d9b067', metalness: 1, roughness: 0.3, transparent: true, opacity: 0 })));
  const pool = flat(new T.PlaneGeometry(1.6, 1.6), glowMat('#ffb050'));
  const checkGlow = flat(new T.PlaneGeometry(2.2, 2.2), glowMat('#ff4a1c'), BOARD_Y + 0.004);
  const drawGlows = [0, 1].map(() => flat(new T.PlaneGeometry(2.2, 2.2), glowMat('#ffc070'), BOARD_Y + 0.004));

  const template = (type: string, color: Color) => templates.get(color + type)!;

  const pieces = new Map<string, Piece>(); // by square
  const all = new Set<Piece>();
  function spawn(type: string, color: Color, square: string) {
    const holder = new T.Group(), inner = template(type, color).clone();
    // A hand never sets pieces square: small random turn. Knights face the opponent, turned 35 degrees
    // so the player sees the head rather than the thin back of the mane (head faces +x in the model).
    inner.rotation.y = (type === 'n' ? (color === 'w' ? PI / 2 : -PI / 2) - 0.6 : 0) + (Math.random() - 0.5) * 0.1;
    holder.add(inner); scene.add(holder);
    const p: Piece = { holder, inner, type, color, sq: square };
    const v = sqVec(square); holder.position.set(v.x, BOARD_Y, v.z);
    pieces.set(square, p); all.add(p);
    return p;
  }
  const captured = { w: { p: 0, o: 0 }, b: { p: 0, o: 0 } };
  // Every played move, so Undo can put its pieces back.
  type Done = { from: string; to: string; color: Color; mover: Piece; victim?: Piece; victimSq: string; rook?: Piece; rookFrom: string; rookTo: string; promo?: Piece; slot?: Vec; pawnSlot?: Vec };
  const hist: Done[] = [];
  function reset(fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR') {
    all.forEach((p) => scene.remove(p.holder)); all.clear(); pieces.clear(); plays.length = 0; hist.length = 0; setGhost(null); hideHint();
    captured.w = { p: 0, o: 0 }; captured.b = { p: 0, o: 0 };
    fen.split(' ')[0].split('/').forEach((row, r) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { f += +ch; continue; }
        spawn(ch.toLowerCase(), ch === ch.toLowerCase() ? 'b' : 'w', 'abcdefgh'[f] + (8 - r)); f++;
      }
    });
    [...last, pool, checkGlow, ...drawGlows].forEach((m) => { m.visible = false; });
    tips.length = 0; checkT = -1; clearTargets();
  }
  // Captured row on the desk in front of the capturer: pawns in front, others behind, 0.62 apart.
  function slotFor(capturer: Color, type: string): Vec {
    const c = captured[capturer], s = capturer === 'w' ? 1 : -1, pawn = type === 'p';
    const i = pawn ? c.p++ : c.o++;
    return { x: s * (-3.1 + i * 0.62), z: s * (pawn ? 5.95 : 5.3) };
  }

  // ---- Timeline playback ----
  type Play = { plan: Plan; t0: number; objs: Map<Seg, Piece>; done: () => void };
  const plays: Play[] = [];
  function play(plan: Plan, m: { from: string; to: string; flags: string; color: Color; promotion?: string }) {
    return new Promise<void>((done) => {
      const objs = new Map<Seg, Piece>();
      const mover = pieces.get(m.from)!;
      const victimSq = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
      const victim = m.flags.includes('c') || m.flags.includes('e') ? pieces.get(victimSq) : undefined;
      pieces.delete(m.from); if (victim) pieces.delete(victimSq);
      let promo: Piece | undefined;
      if (m.promotion) { promo = spawn(m.promotion, m.color, m.to); promo.holder.visible = false; }
      else { pieces.set(m.to, mover); mover.sq = m.to; }
      let rook: Piece | undefined, rf = '', rt = '';
      if (m.flags.includes('k') || m.flags.includes('q')) {
        const r = m.color === 'w' ? '1' : '8'; [rf, rt] = m.flags.includes('k') ? ['h' + r, 'f' + r] : ['a' + r, 'd' + r];
        rook = pieces.get(rf)!; pieces.delete(rf); pieces.set(rt, rook); rook.sq = rt;
      }
      hist.push({ from: m.from, to: m.to, color: m.color, mover, victim, victimSq, rook, rookFrom: rf, rookTo: rt, promo,
        slot: plan.segs.find((x) => x.who === 'captured')?.to, pawnSlot: plan.segs.find((x) => x.who === 'pawnOut')?.to });
      for (const s of plan.segs) {
        const o = s.who === 'mover' || s.who === 'pawnOut' ? mover : s.who === 'captured' ? victim : s.who === 'rook' ? rook : promo;
        if (o) objs.set(s, o);
      }
      const lastSq = [m.from, m.to];
      plays.push({ plan, t0: performance.now(), objs, done: () => { showLast(lastSq, performance.now()); done(); } });
    });
  }
  // Undo the last move with a reversed plan (motion.reversePlan): pieces go back, the captured row shrinks.
  const lastSlots = () => ({ slot: hist.at(-1)?.slot, pawnSlot: hist.at(-1)?.pawnSlot });
  function undo(plan: Plan) {
    return new Promise<void>((done) => {
      const h = hist.pop()!;
      pieces.delete(h.to);
      h.mover.sq = h.from; pieces.set(h.from, h.mover);
      if (h.victim) { h.victim.sq = h.victimSq; pieces.set(h.victimSq, h.victim); captured[h.color][h.victim.type === 'p' ? 'p' : 'o']--; }
      if (h.rook) { pieces.delete(h.rookTo); h.rook.sq = h.rookFrom; pieces.set(h.rookFrom, h.rook); }
      if (h.promo) captured[h.color === 'w' ? 'b' : 'w'].p--;
      const objs = new Map<Seg, Piece>();
      for (const sg of plan.segs) {
        const o = sg.who === 'mover' || sg.who === 'pawnOut' ? h.mover : sg.who === 'captured' ? h.victim : sg.who === 'rook' ? h.rook : h.promo;
        if (o) objs.set(sg, o);
      }
      [...last].forEach((m) => { m.visible = false; });
      const prev = hist.at(-1);
      plays.push({ plan, t0: performance.now(), objs, done: () => {
        if (h.promo) { scene.remove(h.promo.holder); all.delete(h.promo); }
        if (prev) showLast([prev.from, prev.to], performance.now());
        done();
      } });
    });
  }
  function playReturn(plan: Plan, from: string) {
    return new Promise<void>((done) => {
      const p = pieces.get(from)!;
      plays.push({ plan, t0: performance.now(), objs: new Map([[plan.segs[0], p]]), done });
    });
  }
  let lastT = -1;
  const showLast = ([a, b]: string[], now: number) => {
    [a, b].forEach((s, i) => { const v = sqVec(s); last[i].position.x = v.x; last[i].position.z = v.z; last[i].visible = true; });
    lastT = now;
  };
  const tiltOf = (p: Piece, vx: number, vz: number, maxDeg: number) => {
    const sp = Math.hypot(vx, vz), a = pref.calm ? 0 : maxDeg * PI / 180 * Math.min(1, sp / 8); // full lean at 8 squares/s; none in calm
    p.holder.rotation.z = sp > 1e-4 ? a * vx / sp : 0; p.holder.rotation.x = sp > 1e-4 ? -a * vz / sp : 0;
  };
  function stepPlays(now: number) {
    for (let i = plays.length - 1; i >= 0; i--) {
      const pl = plays[i], t = now - pl.t0;
      const latest = new Map<Piece, Seg>();
      for (const [s, o] of pl.objs) if (t >= s.t0 && (!latest.has(o) || s.t0 >= latest.get(o)!.t0)) latest.set(o, s);
      for (const [o, s] of latest) {
        if (s.who === 'promo') o.holder.visible = !s.rev || t < s.t0 + s.dur; // undo: the promoted piece lifts away
        const p = sample(s, t), q = sample(s, t - 16);
        let y = p.y;
        const after = t - (s.t0 + s.dur);
        if (after > 0) { // settle: a small sink and spring back
          const u = Math.min(1, after / (TK.settleMs * TK.speed));
          y -= TK.settleSink * Math.sin(PI * u) * (1 - u);
          o.holder.rotation.x *= 0.8; o.holder.rotation.z *= 0.8;
        } else tiltOf(o, (p.x - q.x) * 62.5, (p.z - q.z) * 62.5, TK.tiltCarryDeg);
        o.holder.position.set(p.x, BOARD_Y + y, p.z);
      }
      if (t >= pl.plan.end) {
        plays.splice(i, 1);
        pl.objs.forEach((o) => { o.holder.rotation.x = o.holder.rotation.z = 0; });
        pl.done();
      }
    }
  }

  // ---- Check, game end ----
  let checkT = -1, checkSq = '';
  function setCheck(square: string | null) {
    if (!square) { checkGlow.visible = false; checkT = -1; return; }
    const v = sqVec(square); checkGlow.position.x = v.x; checkGlow.position.z = v.z; checkGlow.visible = true;
    checkT = performance.now() + TK.checkDelayMs; checkSq = square;
  }
  type Tip = { p: Piece; t0: number; dir: Vec; onImpact: () => void; hit: boolean };
  const tips: Tip[] = [];
  function tipKing(square: string, onImpact: () => void) {
    const p = pieces.get(square); if (!p) return;
    if (pref.calm) { setTimeout(onImpact, 300); return; } // calm: the king stays up
    const a = Math.random() * PI * 2;
    tips.push({ p, t0: performance.now() + 300, dir: { x: Math.cos(a), z: Math.sin(a) }, onImpact, hit: false });
  }
  function drawGlow(squares: string[]) {
    squares.forEach((s, i) => { const v = sqVec(s); drawGlows[i].position.x = v.x; drawGlows[i].position.z = v.z; drawGlows[i].visible = true; (drawGlows[i].material as T.MeshBasicMaterial).opacity = 0; });
  }
  const R0 = 0.37; // base radius, squares
  const axis = new T.Vector3();
  function stepTips(now: number) {
    for (const tp of tips) {
      const t = now - tp.t0; if (t < 0) continue;
      const home = sqVec(tp.p.sq);
      let th: number;
      if (t < 200) th = -2 * PI / 180 * Math.sin(PI / 2 * t / 200);              // lean back
      else if (t < 720) th = -2 * PI / 180 + (80 * PI / 180 + 2 * PI / 180) * ((t - 200) / 520) ** 2; // fall, gravity ease-in
      else th = 80 * PI / 180 - 0.04 * Math.exp(-(t - 720) / 120) * Math.sin((t - 720) / 60); // impact, settle
      if (t >= 720 && !tp.hit) { tp.hit = true; tp.onImpact(); }
      // Pivot about the base edge on the fall side: the base centre swings up and in.
      const a = Math.max(0, th), c = Math.cos(a), s = Math.sin(a);
      tp.p.holder.position.set(home.x + R0 * tp.dir.x * (1 - c), BOARD_Y + R0 * s, home.z + R0 * tp.dir.z * (1 - c));
      tp.p.holder.quaternion.setFromAxisAngle(axis.set(tp.dir.z, 0, -tp.dir.x), th);
    }
  }

  // ---- Camera: play view behind a side, pitched 58 degrees; walks round the table in pass and play ----
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 200);
  // az: 0 behind White, PI behind Black. tilt: degrees past the play pitch; TILT swings over the top to the far side,
  // keeping the board's orientation on screen (players face to face see it from their own side).
  let az = 0, rise = 0, pull = 0, tilt = 0;
  const PITCH = 58, TILT = 180 - 2 * PITCH;
  function placeCamera() {
    const w = host.clientWidth, h = host.clientHeight, aspect = w / h;
    camera.aspect = aspect; camera.fov = aspect < 1 ? 36 : 32;
    const hfov = 2 * Math.atan(Math.tan(camera.fov * PI / 360) * aspect);
    const need = (9.5 * 1.04) / 2; // board with frame plus 4% margin
    const dist = Math.max(need / Math.tan(hfov / 2), need / Math.tan(camera.fov * PI / 360)) * 1.05 * (1 + pull);
    const pitch = (PITCH + rise + tilt) * PI / 180, sx = Math.sin(az), sz = Math.cos(az);
    const k = 0.35 * Math.cos((PITCH + tilt) * PI / 180) / Math.cos(PITCH * PI / 180), lx = k * sx, lz = k * sz;
    camera.position.set(lx + sx * dist * Math.cos(pitch), dist * Math.sin(pitch), lz + sz * dist * Math.cos(pitch));
    camera.up.set(-sx * Math.sin(pitch), Math.cos(pitch), -sz * Math.sin(pitch)); // stays on screen-up through the top
    camera.lookAt(lx, 0, lz);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  const azOf = (c: Color) => (c === 'w' ? 0 : PI);
  type Turn = { az0: number; t0: number; dur: number; fade: boolean; marks: { f: number; res: () => void }[]; tilt?: [number, number] };
  let turning: Turn | null = null;
  // Sit behind `c`; with `mover` on the other side, tilted over to the mover's side.
  const setSide = (c: Color, mover = c) => { turning = null; az = azOf(c); rise = pull = 0; tilt = mover === c ? 0 : TILT; el.style.opacity = '1'; placeCamera(); };
  // Walk round to face `c` over `ms`, or cross-fade (reduced motion). at(f) resolves when the walk is f done.
  function turnTo(c: Color, ms: number, fade: boolean) {
    const tn: Turn = { az0: az, t0: performance.now(), dur: fade ? 240 : ms, fade, marks: [] };
    if (Math.abs(Math.cos(az) - Math.cos(azOf(c))) < 1e-6) tn.dur = 0; // already there
    turning = tn;
    return { at: (f: number) => new Promise<void>((res) => tn.marks.push({ f, res })) };
  }
  // Swing over the board to `c`'s side, the same way: at(f) resolves when the swing is f done.
  function tiltTo(c: Color, ms: number, fade: boolean) {
    const to = c === (Math.cos(az) > 0 ? 'w' : 'b') ? 0 : TILT;
    const tn: Turn = { az0: az, t0: performance.now(), dur: tilt === to ? 0 : fade ? 240 : ms, fade, marks: [], tilt: [tilt, to] };
    turning = tn;
    return { at: (f: number) => new Promise<void>((res) => tn.marks.push({ f, res })) };
  }
  function stepTurn(now: number) {
    const tn = turning; if (!tn) return;
    const u = tn.dur ? Math.min(1, (now - tn.t0) / tn.dur) : 1, [t0, t1] = tn.tilt ?? [0, 0];
    if (tn.fade) { el.style.opacity = String(Math.abs(1 - 2 * u)); if (u >= 0.5) tn.tilt ? (tilt = t1) : (az = tn.az0 + PI); }
    else if (tn.tilt) tilt = t0 + (t1 - t0) * orbitAt(u).turn;
    else { const o = orbitAt(u); az = tn.az0 + PI * o.turn; rise = o.riseDeg; pull = o.pull; }
    if (tn.dur) placeCamera();
    tn.marks = tn.marks.filter((m) => (u >= m.f ? (m.res(), false) : true));
    if (u >= 1) { if (tn.tilt) tilt = t1; az = ((az % (2 * PI)) + 2 * PI) % (2 * PI); rise = pull = 0; el.style.opacity = '1'; placeCamera(); turning = null; }
  }
  new ResizeObserver(placeCamera).observe(host);

  // ---- Input: drag and tap-tap ----
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  const hoverPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  type Held = { p: Piece; from: string; targets: Target[]; x: number; y: number; z: number; vx: number; vz: number; tx: number; tz: number; lift0: number; down: { x: number; y: number }; moved: boolean; touch: boolean; tapSelected: boolean };
  let held: Held | null = null;
  const pointerOnPlane = (e: PointerEvent, h: number) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    hoverPlane.constant = -(BOARD_Y + h);
    return ray.ray.intersectPlane(hoverPlane, new T.Vector3());
  };
  const pieceUnder = (e: PointerEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...pieces.values()].map((p) => p.holder), true)[0];
    if (hit) for (const p of pieces.values()) { let o: T.Object3D | null = hit.object; while (o) { if (o === p.holder) return p; o = o.parent; } }
    const pt = pointerOnPlane(e, 0); const s = pt && sqName(pt.x, pt.z);
    return s ? pieces.get(s) ?? s : null; // a piece, or an empty square's name
  };
  let targetsT = 0, shownTargets: Target[] = [], targetsFrom = '';
  function showTargets(from: string, ts: Target[]) {
    shownTargets = ts; targetsFrom = from; targetsT = performance.now();
    let di = 0, ri = 0;
    for (const t of ts) {
      const v = sqVec(t.to), m = t.capture ? rings[ri++] : dots[di++];
      if (!m) continue;
      m.position.set(v.x, BOARD_Y + 0.006, v.z); m.visible = true; (m.material as T.MeshStandardMaterial).opacity = 0;
    }
  }
  function clearTargets() { shownTargets = []; [...dots, ...rings].forEach((m) => { m.visible = false; }); pool.visible = false; }

  function pickUp(p: Piece, e?: PointerEvent, tapSelected = false) {
    const v = sqVec(p.sq);
    held = { p, from: p.sq, targets: opts.targets(p.sq), x: v.x, y: 0, z: v.z, vx: 0, vz: 0, tx: v.x, tz: v.z, lift0: performance.now(), down: { x: e?.clientX ?? 0, y: e?.clientY ?? 0 }, moved: false, touch: e?.pointerType === 'touch', tapSelected };
    showTargets(p.sq, held.targets);
    opts.onPickup();
  }
  function release(toSq: string | null) {
    const h = held!; held = null; clearTargets();
    const drag = { x: h.x, y: h.y, z: h.z };
    if (toSq && toSq !== h.from && h.targets.some((t) => t.to === toSq)) opts.onMove(h.from, toSq, h.moved ? { drag } : { fromY: h.y });
    else opts.onReturn(h.from, drag);
  }
  let selected: Held | null = null; // tap-tap: piece hovering, waiting for its target tap
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    const u = pieceUnder(e);
    if (selected) {
      const toSq = typeof u === 'string' ? u : u?.sq ?? null;
      if (u && typeof u !== 'string' && u !== selected.p && opts.canPick(u.sq)) { // switch to another own piece
        held = selected; selected = null; release(null); pickUp(u, e); return;
      }
      held = selected; selected = null; release(toSq); return;
    }
    if (u && typeof u !== 'string' && opts.canPick(u.sq)) pickUp(u, e);
    else if (!u) opts.onTapOff();
  });
  el.addEventListener('pointermove', (e) => {
    if (!held) return;
    if (!held.moved && Math.hypot(e.clientX - held.down.x, e.clientY - held.down.y) > 6) held.moved = true;
    if (!held.moved) return;
    const pt = pointerOnPlane(e, TK.liftHover);
    if (pt) { const k = held.touch ? 0.6 : 0; held.tx = pt.x - k * Math.sin(az); held.tz = pt.z - k * Math.cos(az); } // sit above the thumb
  });
  el.addEventListener('pointerup', () => {
    if (!held) return;
    if (!held.moved) { selected = held; held = null; return; } // a tap: keep it lifted
    release(sqName(held.x, held.z));
  });
  el.addEventListener('pointercancel', () => { if (held) release(null); });

  // Keyboard play: a tap on a named square, Escape puts a lifted piece back, and a gilt frame marks the square.
  function tap(sq: string) {
    const u = pieces.get(sq);
    if (selected) {
      held = selected; selected = null;
      if (u && u !== held.p && opts.canPick(sq)) { release(null); pickUp(u); selected = held; held = null; } // switch pieces
      else release(sq);
      return;
    }
    if (u && opts.canPick(sq)) { pickUp(u); selected = held; held = null; }
  }
  const cancel = () => { if (selected) { held = selected; selected = null; release(null); } };
  const frameShape = new T.Shape([new T.Vector2(-0.48, -0.48), new T.Vector2(0.48, -0.48), new T.Vector2(0.48, 0.48), new T.Vector2(-0.48, 0.48)]);
  frameShape.holes.push(new T.Path([new T.Vector2(-0.42, -0.42), new T.Vector2(-0.42, 0.42), new T.Vector2(0.42, 0.42), new T.Vector2(0.42, -0.42)]));
  const focusFrame = new T.Mesh(new T.ShapeGeometry(frameShape).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: '#e2bd74', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
  focusFrame.renderOrder = 6; focusFrame.visible = false; scene.add(focusFrame);
  function setFocus(s: string | null) { focusFrame.visible = !!s; if (s) { const v = sqVec(s); focusFrame.position.set(v.x, BOARD_Y + 0.014, v.z); } }

  function stepHeld(now: number, dt: number) {
    const h = held ?? selected; if (!h) return;
    const lu = Math.min(1, (now - h.lift0) / TK.hoverMs);
    h.y = TK.liftHover * (1 - Math.pow(1 - lu, 3));
    const w = h.p.type === 'k' || h.p.type === 'q' ? TK.followOmegaHeavy : TK.followOmega, z = TK.followDamping;
    for (let s = 0, n = Math.ceil(dt / 4); s < n; s++) { // spring follow, small steps
      const st = dt / n / 1000;
      h.vx += (w * w * (h.tx - h.x) - 2 * z * w * h.vx) * st; h.vz += (w * w * (h.tz - h.z) - 2 * z * w * h.vz) * st;
      h.x += h.vx * st; h.z += h.vz * st;
    }
    h.p.holder.position.set(h.x, BOARD_Y + h.y, h.z);
    tiltOf(h.p, h.vx, h.vz, TK.tiltDragDeg);
    const s = sqName(h.x, h.z), legal = s && h.targets.some((t) => t.to === s);
    pool.visible = !!legal && h.moved;
    if (legal) { const v = sqVec(s!); pool.position.x = v.x; pool.position.z = v.z; (pool.material as T.MeshBasicMaterial).opacity = 0.55; }
  }

  // ---- Hint arrow: a pencil-grey line drawn from piece to square over 400 ms ----
  const hintMat = new T.MeshBasicMaterial({ color: '#a7a49c', transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  const shaft = new T.Mesh(new T.PlaneGeometry(1, 0.075).rotateX(-PI / 2).translate(0.5, 0, 0), hintMat);
  const head = new T.Mesh(new T.ShapeGeometry(new T.Shape([new T.Vector2(0, -0.17), new T.Vector2(0.3, 0), new T.Vector2(0, 0.17)])).rotateX(-PI / 2), hintMat);
  const hintArrow = new T.Group(); hintArrow.add(shaft, head); hintArrow.visible = false; hintArrow.renderOrder = shaft.renderOrder = head.renderOrder = 5; scene.add(hintArrow);
  let hintT = -1, hintLen = 0, hintOut = -1;
  function showHint(from: string, to: string) {
    const a = sqVec(from), b = sqVec(to), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    hintArrow.position.set(a.x + dx / d * 0.2, BOARD_Y + 0.012, a.z + dz / d * 0.2);
    hintArrow.rotation.y = Math.atan2(-dz, dx); hintLen = d - 0.2 - 0.3 - 0.05;
    hintArrow.visible = true; hintT = performance.now(); hintOut = -1;
  }
  const hideHint = () => { if (hintArrow.visible && hintOut < 0) hintOut = performance.now(); };
  function stepHint(now: number) {
    if (!hintArrow.visible) return;
    const u = Math.min(1, (now - hintT) / 400), e = 1 - (1 - u) ** 3;
    shaft.scale.x = Math.max(1e-3, hintLen * e); head.position.x = hintLen * e; head.scale.setScalar(Math.min(1, u * 3));
    const fade = hintOut < 0 ? 1 : 1 - (now - hintOut) / 250;
    hintMat.opacity = 0.8 * Math.max(0, fade);
    if (fade <= 0) hintArrow.visible = false;
  }

  // ---- Premove: a ghost of the piece at 40% on its target square ----
  let ghost: T.Object3D | null = null;
  function setGhost(pm: { from: string; to: string } | null) {
    if (ghost) { scene.remove(ghost); ghost = null; }
    const p = pm && pieces.get(pm.from); if (!p || !pm) return;
    ghost = new T.Group(); ghost.add(p.inner.clone()); // keep the node's own (quantization) transform
    ghost.traverse((o) => {
      const m = o as T.Mesh; if (!m.isMesh) return;
      m.material = (m.material as T.Material).clone(); Object.assign(m.material, { transparent: true, opacity: 0.4, depthWrite: false });
      m.castShadow = false;
    });
    const v = sqVec(pm.to); ghost.position.set(v.x, BOARD_Y, v.z); scene.add(ghost);
  }

  // ---- Frame loop ----
  // Render on demand (motion-spec): full rate while anything moves or for 2 s after any touch or scene call,
  // otherwise 20 fps, just enough for the fire's flicker.
  let prev = performance.now(), awakeUntil = 0;
  const wake = (ms = 2000) => { awakeUntil = Math.max(awakeUntil, performance.now() + ms); };
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel'] as const) el.addEventListener(ev, () => wake(), { passive: true });
  new ResizeObserver(() => wake(500)).observe(host);
  renderer.setAnimationLoop((now: number) => {
    if (!plays.length && !held && !turning && now > awakeUntil && now - prev < 50) return;
    const dt = Math.min(50, now - prev); prev = now;
    stepPlays(now); stepHeld(now, dt); stepTips(now); stepTurn(now); stepHint(now);
    if (shownTargets.length) { // dots fade in nearest first, 8 ms per square
      const from = sqVec(targetsFrom); let di = 0, ri = 0;
      for (const t of shownTargets) {
        const v = sqVec(t.to), m = t.capture ? rings[ri++] : dots[di++]; if (!m) continue;
        const d = Math.max(Math.abs(v.x - from.x), Math.abs(v.z - from.z));
        (m.material as T.MeshStandardMaterial).opacity = Math.min(1, Math.max(0, (now - targetsT - d * 8) / 120)) * 0.9;
      }
    }
    if (lastT > 0) lastMat.opacity = 0.22 * Math.min(1, (now - lastT) / 200);
    if (checkT > 0 && now > checkT) { // bloom, one pulse, hold at 40%
      const t = now - checkT, m = checkGlow.material as T.MeshBasicMaterial;
      m.opacity = pref.calm ? 0.4 : t < 280 ? t / 280 : t < 700 ? 1 - 0.6 * Math.sin(PI / 2 * (t - 280) / 420) : 0.4; // calm: a still glow
      const k = pieces.get(checkSq);
      if (k && t < 300 && !pref.calm) k.inner.rotation.z = 1.5 * PI / 180 * Math.sin(PI * 2 * t / 300); else if (k) k.inner.rotation.z = 0;
    }
    drawGlows.forEach((g) => { if (g.visible) { const m = g.material as T.MeshBasicMaterial; m.opacity = Math.min(0.6, m.opacity + dt / 1500); } });
    fire.intensity = fireBase * (0.82 + 0.1 * Math.sin(now / 90) + 0.08 * Math.sin(now / 37 + 1.3) + 0.06 * Math.sin(now / 213));
    renderer.render(scene, camera);
  });

  // Screen position of a square's centre (used by the dev-only test hook).
  const screenOf = (s: string) => {
    const v = sqVec(s), p = new T.Vector3(v.x, BOARD_Y, v.z).project(camera), r = el.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  };
  const ready = Promise.all([setReady, envReady]);
  const api = { ready, reset, setSide, turnTo, tiltTo, play, playReturn, undo, lastSlots, showHint, hideHint, setGhost, slotFor, setCheck, tipKing, drawGlow, screenOf, tap, cancel, setFocus, facing: (): Color => (Math.cos(az) >= 0 ? 'w' : 'b'), clearSelection: () => { selected = null; clearTargets(); }, pieceAt: (s: string) => pieces.get(s) };
  // Every call from the app (a move, a hint, a check...) wakes the loop to full rate.
  for (const [k, f] of Object.entries(api)) if (typeof f === 'function') (api as any)[k] = (...a: unknown[]) => { wake(); return (f as (...x: unknown[]) => unknown)(...a); };
  return api;
}

function buildChessSceneBench(T, host, opts) {
  const RBG = opts.RoundedBoxGeometry, Q = opts.q;
  const W = opts.width, H = opts.height, mode = opts.mode || 'game';
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dpr));
  renderer.setSize(W, H);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = Q.shadow > 0;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = W + 'px';
  renderer.domElement.style.height = H + 'px';
  host.appendChild(renderer.domElement);

  const scene = new T.Scene();
  scene.background = new T.Color('#120a06');
  const aniso = renderer.capabilities.getMaxAnisotropy();

  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  function woodTex(base, grain, size, lines, contrast) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, size, size);
    for (let i = 0; i < lines; i++) {
      const y0 = rnd() * size, amp = 1 + rnd() * 5, fr = 0.003 + rnd() * 0.012, ph = rnd() * 6.28;
      g.beginPath();
      for (let x = 0; x <= size; x += 6) {
        const y = y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.3 + ph * 2) * amp * 0.35;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokeStyle = grain;
      g.globalAlpha = (0.04 + rnd() * 0.14) * contrast;
      g.lineWidth = 0.4 + rnd() * 2.4;
      g.stroke();
    }
    g.globalAlpha = 1;
    const img = g.getImageData(0, 0, size, size), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding; t.anisotropy = aniso; t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }

  function surfaceMaps(tex, strength, rBase, rVar) {
    const c = tex.image, w = c.width, hh = c.height;
    const src = c.getContext('2d').getImageData(0, 0, w, hh).data;
    const L = new Float32Array(w * hh);
    for (let i = 0; i < w * hh; i++) L[i] = (src[i*4] * 0.3 + src[i*4+1] * 0.59 + src[i*4+2] * 0.11) / 255;
    const nc = document.createElement('canvas'); nc.width = w; nc.height = hh;
    const rc = document.createElement('canvas'); rc.width = w; rc.height = hh;
    const nd = nc.getContext('2d').createImageData(w, hh), rd = rc.getContext('2d').createImageData(w, hh);
    const at = (x, y) => L[((y + hh) % hh) * w + ((x + w) % w)];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      const dx = (at(x+1,y) - at(x-1,y)) * strength, dy = (at(x,y+1) - at(x,y-1)) * strength;
      const len = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      nd.data[i] = (-dx/len*0.5+0.5)*255; nd.data[i+1] = (dy/len*0.5+0.5)*255; nd.data[i+2] = (1/len*0.5+0.5)*255; nd.data[i+3] = 255;
      const r = Math.max(0, Math.min(1, rBase + (0.5 - at(x,y)) * rVar)) * 255;
      rd.data[i] = rd.data[i+1] = rd.data[i+2] = r; rd.data[i+3] = 255;
    }
    nc.getContext('2d').putImageData(nd, 0, 0); rc.getContext('2d').putImageData(rd, 0, 0);
    const n = new T.CanvasTexture(nc), r = new T.CanvasTexture(rc);
    [n, r].forEach((t) => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso; t.repeat.copy(tex.repeat); });
    return { normalMap: n, roughnessMap: r };
  }

  // Environment for reflections: warm room with two soft boxes.
  const pm = new T.PMREMGenerator(renderer);
  const env = new T.Scene();
  const gc = document.createElement('canvas'); gc.width = 4; gc.height = 256;
  const gg = gc.getContext('2d'); const grad = gg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5a3b22'); grad.addColorStop(0.5, '#24160d'); grad.addColorStop(1, '#0c0705');
  gg.fillStyle = grad; gg.fillRect(0, 0, 4, 256);
  const gt = new T.CanvasTexture(gc); gt.encoding = T.sRGBEncoding;
  env.add(new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.MeshBasicMaterial({ map: gt, side: T.BackSide })));
  const softbox = (w, h, x, y, z, col, k) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(k), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  softbox(10, 6, -8, 16, 8, '#ffdcae', 4);
  softbox(14, 3, 10, 8, -10, '#c8d2ff', 1.4);
  softbox(4, 12, 14, 6, 6, '#ffcf96', 1.2);
  scene.environment = pm.fromScene(env, 0.035).texture;

  // Lights
  const key = new T.SpotLight('#ffd29a', 3.0, 0, 0.5, 1, 1);
  key.position.set(-5.5, 15, 7.5); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.set(Q.shadow || 512, Q.shadow || 512); key.angle = 0.42; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  key.shadow.camera.near = 6; key.shadow.camera.far = 40;
  scene.add(key, key.target);
  scene.add(new T.HemisphereLight('#ffe6c6', '#1a0f08', 0.16));
  const rim = new T.DirectionalLight('#b7c6ff', 0.55); rim.position.set(5, 7, -11); scene.add(rim);

  // Study room: a brass desk lamp overhead (key), dusk window to the left, fire to the right.
  const room = opts.room !== false;
  let fire = null, fireBase = 0;
  if (room) {
    renderer.toneMappingExposure = 0.84;
    key.color.set('#ffcf94'); key.intensity = 1.9;
    // Window light, projected through a mullioned window (gobo)
    const wc = document.createElement('canvas'); wc.width = 512; wc.height = 512;
    const wg = wc.getContext('2d'); wg.fillStyle = '#000'; wg.fillRect(0, 0, 512, 512);
    const cols = 3, rows = 4, pad = 40, bar = 24, pw = (512 - pad * 2 - bar * (cols - 1)) / cols, ph = (512 - pad * 2 - bar * (rows - 1)) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = pad + c * (pw + bar), y = pad + r * (ph + bar);
      const gr = wg.createLinearGradient(x, y, x + pw, y + ph); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b9c4d8');
      wg.fillStyle = gr; wg.fillRect(x, y, pw, ph);
    }
    wg.globalAlpha = 0.25; wg.strokeStyle = '#000';
    for (let i = 0; i < 90; i++) { const x = rnd() * 512, y = rnd() * 512, l = 10 + rnd() * 30; wg.lineWidth = 1 + rnd() * 2; wg.beginPath(); wg.moveTo(x, y); wg.lineTo(x + 2, y + l); wg.stroke(); }
    wg.globalAlpha = 1;
    const bl = document.createElement('canvas'); bl.width = bl.height = 512; const bg2 = bl.getContext('2d'); bg2.filter = 'blur(3px)'; bg2.drawImage(wc, 0, 0);
    const gobo = new T.CanvasTexture(bl); gobo.encoding = T.sRGBEncoding;
    const win = new T.SpotLight('#b4c6ff', 3.4, 0, 0.5, 0.15, 1);
    win.position.set(-17, 13, -7); win.target.position.set(0.5, 0, 0.5); win.map = gobo;
    win.castShadow = Q.winShadow; win.shadow.mapSize.set(1024, 1024); win.shadow.bias = -0.0004; win.shadow.normalBias = 0.02; win.shadow.camera.near = 8; win.shadow.camera.far = 50;
    scene.add(win, win.target);
    rim.intensity = 0.25;
    // Fire from the hearth on the right, flickering
    fire = new T.PointLight('#ff7a2e', 1.6, 0, 1); fire.position.set(13, 1.6, 3.5); fireBase = 1.6; scene.add(fire);
  }

  // Desk: mahogany top with a green leather writing inlay and gilt tooling
  const tableTex = woodTex(room ? '#3b150b' : '#22120a', '#0a0302', 1024, 560, 1.5); tableTex.repeat.set(3, 3);
  const table = new T.Mesh(new T.PlaneGeometry(26, 40), new (Q.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ map: tableTex, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2, color: '#9a7462' }));
  table.rotation.x = -Math.PI / 2; table.position.y = -0.44; table.receiveShadow = true; scene.add(table);
  if (room) {
    const lw = 15, ld = 24, lc2 = document.createElement('canvas'); lc2.width = 1024; lc2.height = Math.round(1024 * ld / lw);
    const lx = lc2.getContext('2d'); lx.fillStyle = '#1f3527'; lx.fillRect(0, 0, lc2.width, lc2.height);
    const im = lx.getImageData(0, 0, lc2.width, lc2.height), dd = im.data;
    for (let i = 0; i < dd.length; i += 4) { const n = (rnd() - 0.5) * 16; dd[i] += n; dd[i + 1] += n * 1.1; dd[i + 2] += n; }
    lx.putImageData(im, 0, 0);
    lx.globalAlpha = 0.08; for (let i = 0; i < 1400; i++) { lx.fillStyle = rnd() > 0.5 ? '#000' : '#6f8f6c'; lx.beginPath(); lx.arc(rnd() * lc2.width, rnd() * lc2.height, 1 + rnd() * 3, 0, 6.3); lx.fill(); }
    lx.globalAlpha = 1;
    const gold = (inset, w) => { lx.strokeStyle = '#c99a4c'; lx.lineWidth = w; lx.strokeRect(inset, inset, lc2.width - inset * 2, lc2.height - inset * 2); };
    gold(26, 5); gold(40, 2); gold(52, 1.2);
    const ltex = new T.CanvasTexture(lc2); ltex.encoding = T.sRGBEncoding; ltex.anisotropy = aniso;
    const leather = new T.Mesh(new T.PlaneGeometry(lw, ld), new T.MeshStandardMaterial({ map: ltex, roughness: 0.72, metalness: 0.05 }));
    leather.rotation.x = -Math.PI / 2; leather.position.y = -0.437; leather.receiveShadow = true; scene.add(leather);
    // A pair of cloth-bound books at the board's far corner
    const bookCols = ['#5a1a17', '#16324a', '#2c4a2e'];
    [[0, 3.0, 2.2, 0.55, -0.12], [1, 2.8, 2.0, 0.5, 0.2], [2, 2.6, 1.9, 0.45, -0.05]].reduce((y, [ci, w, d, h, rot]) => {
      const g = new T.Group();
      const cover = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: bookCols[ci], roughness: 0.8 }));
      const pages = new T.Mesh(new T.BoxGeometry(w - 0.12, h - 0.1, d - 0.02), new T.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.9 }));
      pages.position.x = 0.07; cover.castShadow = pages.castShadow = true; cover.receiveShadow = true; g.add(cover, pages);
      const band = new T.Mesh(new T.BoxGeometry(0.02, h * 0.18, d * 1.002), new T.MeshStandardMaterial({ color: '#c99a4c', metalness: 1, roughness: 0.3 }));
      band.position.set(-w / 2 - 0.005, 0, 0); g.add(band);
      g.position.set(-7.4, y + h / 2, -3.8); g.rotation.y = rot; scene.add(g);
      return y + h;
    }, -0.44);
  }
  // Hero backdrop: the study behind the table, painted and thrown out of focus
  if (room && mode === 'hero') {
    const pc = document.createElement('canvas'); pc.width = 1024; pc.height = 560;
    const px = pc.getContext('2d');
    px.fillStyle = '#1a0d07'; px.fillRect(0, 0, 1024, 560);
    // panelled wall
    for (let i = 0; i < 6; i++) { px.fillStyle = '#2a140b'; px.fillRect(i * 175 + 12, 340, 150, 180); px.strokeStyle = '#4a2614'; px.lineWidth = 4; px.strokeRect(i * 175 + 22, 350, 130, 160); }
    // window (left of centre): dusk sky with rain on the glass
    const wx = 250, wy = 50, ww = 200, wh = 270;
    const sky = px.createLinearGradient(0, wy, 0, wy + wh); sky.addColorStop(0, '#22345a'); sky.addColorStop(0.65, '#5d719b'); sky.addColorStop(1, '#b8916c');
    px.fillStyle = sky; px.fillRect(wx, wy, ww, wh);
    px.strokeStyle = 'rgba(220,230,255,0.4)'; px.lineWidth = 1.5; for (let i = 0; i < 110; i++) { const x = wx + rnd() * ww, y = wy + rnd() * wh; px.beginPath(); px.moveTo(x, y); px.lineTo(x - 2, y + 14); px.stroke(); }
    px.fillStyle = '#140a05'; [[wx, wy, ww, 9], [wx, wy + wh - 12, ww, 12], [wx, wy, 9, wh], [wx + ww - 9, wy, 9, wh], [wx + ww / 2 - 4, wy, 8, wh], [wx, wy + wh / 3, ww, 7], [wx, wy + wh * 2 / 3, ww, 7]].forEach((r) => px.fillRect(...r));
    px.fillStyle = '#4a1612'; px.fillRect(wx - 46, 20, 44, 330); px.fillRect(wx + ww + 2, 20, 40, 330);
    // bookcase (centre)
    for (let sh = 0; sh < 4; sh++) {
      const y = 40 + sh * 74; px.fillStyle = '#3b1d0e'; px.fillRect(500, y + 62, 200, 10);
      let x = 504; while (x < 696) { const w = 10 + rnd() * 15, h = 40 + rnd() * 18; const cs = ['#5a1a17', '#16324a', '#2c4a2e', '#7a5a2e', '#3d2516', '#6b3a1e']; px.fillStyle = cs[Math.floor(rnd() * cs.length)]; px.fillRect(x, y + 62 - h, Math.min(w, 698 - x) - 1.5, h); px.fillStyle = 'rgba(214,170,90,0.7)'; px.fillRect(x + 1, y + 62 - h + 8, Math.min(w, 698 - x) - 3.5, 2); x += w; }
    }
    // fireplace (right of centre) with glow
    px.fillStyle = '#2b1a12'; px.fillRect(720, 210, 210, 24); px.fillStyle = '#0a0503'; px.fillRect(748, 234, 154, 110);
    const fg = px.createRadialGradient(825, 330, 6, 825, 320, 170); fg.addColorStop(0, 'rgba(255,196,96,1)'); fg.addColorStop(0.25, 'rgba(255,120,40,0.85)'); fg.addColorStop(1, 'rgba(255,90,20,0)');
    px.fillStyle = fg; px.fillRect(620, 150, 404, 410);
    // brass lamp glow over the bookcase
    const lg2 = px.createRadialGradient(600, 110, 4, 600, 110, 200); lg2.addColorStop(0, 'rgba(255,214,150,0.45)'); lg2.addColorStop(1, 'rgba(255,214,150,0)'); px.fillStyle = lg2; px.fillRect(400, 0, 400, 330);
    const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 560; const bx = bc.getContext('2d'); bx.filter = 'blur(5px)'; bx.drawImage(pc, 0, 0);
    const bt = new T.CanvasTexture(bc); bt.encoding = T.sRGBEncoding;
    const back = new T.Mesh(new T.PlaneGeometry(64, 35), new T.MeshBasicMaterial({ map: bt, toneMapped: false, color: '#a89888' }));
    back.position.set(-4, -1, -19); back.lookAt(6, 2, 10); scene.add(back);
  }

  // Board
  const maple = woodTex('#d6a96f', '#7e4a26', 2048 * Q.tex, 1400 * Q.tex, 1.35);
  const walnut = woodTex('#6a3b1f', '#1e0f06', 2048 * Q.tex, 1500 * Q.tex, 1.4);
  const frameWood = woodTex('#4a2a16', '#140904', 2048 * Q.tex, 1100 * Q.tex, 1.3);
  const frameMat = new (Q.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ map: frameWood, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 });
  const boardFrame = new T.Mesh(new T.BoxGeometry(9.5, 0.44, 9.5), frameMat);
  boardFrame.position.y = -0.22; boardFrame.castShadow = true; boardFrame.receiveShadow = true; scene.add(boardFrame);
  const mapleS = Q.normals ? surfaceMaps(maple, 3.0, 0.55, 0.6) : {}, walnutS = Q.normals ? surfaceMaps(walnut, 3.0, 0.55, 0.6) : {};
  const lightMat = new (Q.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ map: maple, ...mapleS, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.75, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const darkMat = new (Q.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ map: walnut, ...walnutS, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.75, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const geo = new RBG(0.992, 0.04, 0.992, 3, 0.008);
    const uv = geo.attributes.uv, ox = rnd() * 0.5, oy = rnd() * 0.5;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5 + ox, uv.getY(i) * 0.5 + oy);
    const tile = new T.Mesh(geo, (r + f) % 2 === 1 ? lightMat : darkMat);
    tile.position.set(f - 3.5, 0.02, 3.5 - r);
    if ((r + f) % 2 === 0) tile.rotation.y = Math.PI / 2;
    tile.receiveShadow = true; scene.add(tile);
  }
  const brass = new T.MeshStandardMaterial({ color: '#d6ab5c', metalness: 1, roughness: 0.26 });
  [[0, 4.09, 8.24, 0.06], [0, -4.09, 8.24, 0.06], [4.09, 0, 0.06, 8.24], [-4.09, 0, 0.06, 8.24]].forEach(([x, z, w, d]) => {
    const b = new T.Mesh(new T.BoxGeometry(w, 0.03, d), brass); b.position.set(x, 0.006, z); b.receiveShadow = true; scene.add(b);
  });
  // Engraved coordinates on the frame
  const lc = document.createElement('canvas'); lc.width = 1024; lc.height = 1024;
  const lg = lc.getContext('2d'); lg.fillStyle = '#d9b46a'; lg.font = '600 34px Georgia, serif'; lg.textAlign = 'center'; lg.textBaseline = 'middle';
  const u = 1024 / 9.5;
  for (let i = 0; i < 8; i++) {
    const p = (i + 0.75) * u + u * 0.25;
    lg.fillText('abcdefgh'[i], (0.75 + i + 0.5) * u, 1024 - 0.36 * u);
    lg.fillText(String(8 - i), 0.36 * u, (0.75 + i + 0.5) * u);
  }
  const lt = new T.CanvasTexture(lc); lt.encoding = T.sRGBEncoding; lt.anisotropy = aniso;
  const labels = new T.Mesh(new T.PlaneGeometry(9.5, 9.5), new T.MeshStandardMaterial({ map: lt, transparent: true, metalness: 0.9, roughness: 0.3, depthWrite: false }));
  labels.rotation.x = -Math.PI / 2; labels.position.y = 0.002; scene.add(labels);

  // Last-move highlights
  const hlMat = new T.MeshBasicMaterial({ color: '#ffc24d', transparent: true, opacity: 0.22, depthWrite: false });
  const hl = [0, 1].map(() => { const m = new T.Mesh(new T.PlaneGeometry(0.98, 0.98), hlMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.042; m.visible = false; scene.add(m); return m; });

  // Pieces
  const boxwood = woodTex('#ecd3a6', '#b48a55', 2048 * Q.tex, 600 * Q.tex, 0.7);
  const ebonyT = woodTex('#2a1a10', '#0a0604', 2048 * Q.tex, 800 * Q.tex, 1.2);
  const whiteMat = new (Q.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ map: boxwood, ...(Q.normals ? surfaceMaps(boxwood, 2.0, 0.45, 0.4) : {}), normalScale: new T.Vector2(0.35, 0.35), roughness: 0.8, clearcoat: 0.9, clearcoatRoughness: 0.14, sheen: 0.2, sheenRoughness: 0.6, sheenColor: new T.Color('#fff0d8') });
  const blackMat = new (Q.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ map: ebonyT, ...(Q.normals ? surfaceMaps(ebonyT, 2.0, 0.4, 0.4) : {}), normalScale: new T.Vector2(0.35, 0.35), roughness: 0.75, clearcoat: 1, clearcoatRoughness: 0.1 });
  const S = 0.86;
  const feltMat = new T.MeshStandardMaterial({ color: '#1f3a26', roughness: 1 });
  const base = [[0, 0], [0.34, 0], [0.355, 0.02], [0.355, 0.06], [0.325, 0.085], [0.3, 0.095], [0.3, 0.12], [0.27, 0.14]];
  const lathe = (pts) => {
    const v = pts.map(([x, y]) => new T.Vector3(x * S, y * S, 0));
    const curve = new T.CatmullRomCurve3(v, false, 'centripetal', 0.5);
    const sm = curve.getPoints(Math.round(pts.length * Q.prof)).map((p) => new T.Vector2(Math.max(0, p.x), p.y));
    sm[0].set(0, 0); sm[sm.length - 1].x = 0;
    return new T.LatheGeometry(sm, Q.seg);
  };
  const profiles = {
    p: base.concat([[0.2, 0.17], [0.14, 0.25], [0.105, 0.36], [0.1, 0.4], [0.165, 0.42], [0.17, 0.445], [0.1, 0.465], [0.07, 0.48], [0, 0.48]]),
    r: base.concat([[0.25, 0.17], [0.2, 0.24], [0.19, 0.5], [0.235, 0.54], [0.245, 0.58], [0.23, 0.6], [0.23, 0.62], [0, 0.62]]),
    b: base.concat([[0.2, 0.17], [0.13, 0.27], [0.095, 0.44], [0.09, 0.5], [0.165, 0.52], [0.17, 0.545], [0.09, 0.57], [0.12, 0.61], [0.145, 0.68], [0.13, 0.76], [0.085, 0.83], [0.03, 0.865], [0, 0.87]]),
    q: base.concat([[0.22, 0.17], [0.14, 0.29], [0.1, 0.5], [0.1, 0.62], [0.185, 0.64], [0.19, 0.67], [0.1, 0.7], [0.115, 0.74], [0.18, 0.86], [0.2, 0.88], [0.14, 0.885], [0.1, 0.9], [0, 0.92]]),
    k: base.concat([[0.22, 0.17], [0.14, 0.29], [0.1, 0.52], [0.1, 0.64], [0.19, 0.66], [0.195, 0.69], [0.1, 0.72], [0.115, 0.76], [0.17, 0.86], [0.18, 0.88], [0.12, 0.9], [0.13, 0.94], [0, 0.95]]),
    n: base.concat([[0.27, 0.17], [0.27, 0.19], [0, 0.19]])
  };
  const geos = {};
  Object.keys(profiles).forEach((k) => { geos[k] = lathe(profiles[k]); });
  const knightShape = new T.Shape();
  const ks = (x, y) => [x * S, y * S];
  knightShape.moveTo(...ks(-0.21, 0.17));
  knightShape.lineTo(...ks(0.2, 0.17));
  knightShape.quadraticCurveTo(...ks(0.21, 0.28), ...ks(0.13, 0.38));
  knightShape.quadraticCurveTo(...ks(0.18, 0.44), ...ks(0.29, 0.5));
  knightShape.quadraticCurveTo(...ks(0.37, 0.54), ...ks(0.345, 0.6));
  knightShape.quadraticCurveTo(...ks(0.32, 0.665), ...ks(0.24, 0.665));
  knightShape.quadraticCurveTo(...ks(0.17, 0.7), ...ks(0.12, 0.78));
  knightShape.lineTo(...ks(0.095, 0.885));
  knightShape.lineTo(...ks(0.045, 0.805));
  knightShape.lineTo(...ks(-0.005, 0.865));
  knightShape.quadraticCurveTo(...ks(-0.06, 0.8), ...ks(-0.12, 0.74));
  knightShape.quadraticCurveTo(...ks(-0.27, 0.6), ...ks(-0.255, 0.4));
  knightShape.quadraticCurveTo(...ks(-0.25, 0.25), ...ks(-0.21, 0.17));
  const headGeo = new T.ExtrudeGeometry(knightShape, { depth: 0.15, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035, bevelSegments: 6, curveSegments: 16 });
  headGeo.translate(0, 0, -0.075);
  const sphere = (r) => new T.SphereGeometry(r * S, Math.round(Q.seg * 0.6), Math.round(Q.seg * 0.3));

  function makePiece(type, white) {
    const g = new T.Group();
    const mat = white ? whiteMat : blackMat;
    const add = (geo, y, x, z) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, (y || 0) * S, z || 0); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(geos[type]);
    const felt = new T.Mesh(new T.CylinderGeometry(0.33 * S, 0.33 * S, 0.012, 96), feltMat); felt.position.y = -0.006; g.add(felt);
    if (type === 'p') add(sphere(0.135), 0.59);
    if (type === 'b') add(sphere(0.045), 0.9);
    if (type === 'r') {
      for (let i = 0; i < 4; i++) {
        const seg = new T.LatheGeometry([[0.15, 0], [0.235, 0], [0.235, 0.11], [0.15, 0.11], [0.15, 0]].map(([x, y]) => new T.Vector2(x * S, y * S)), 8, i * Math.PI / 2 + 0.25, Math.PI / 2 - 0.5);
        add(seg, 0.62);
      }
    }
    if (type === 'q') { for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; add(sphere(0.032), 0.895, Math.cos(a) * 0.185 * S, Math.sin(a) * 0.185 * S); } add(sphere(0.06), 0.97); }
    if (type === 'k') { add(new T.BoxGeometry(0.06 * S, 0.22 * S, 0.06 * S), 1.05); add(new T.BoxGeometry(0.17 * S, 0.06 * S, 0.06 * S), 1.07); }
    if (type === 'n') { const h = add(headGeo, 0); h.rotation.y = white ? Math.PI : 0; }
    scene.add(g);
    return g;
  }

  const sqPos = (sq) => ({ x: 'abcdefgh'.indexOf(sq[0]) - 3.5, z: 3.5 - (Number(sq[1]) - 1) });
  const pieces = {};
  function setupStart() {
    Object.values(pieces).forEach((p) => scene.remove(p.obj));
    Object.keys(pieces).forEach((k) => delete pieces[k]);
    const back = 'rnbqkbnr', files = 'abcdefgh';
    for (let f = 0; f < 8; f++) {
      [['w', back[f], files[f] + '1'], ['w', 'p', files[f] + '2'], ['b', back[f], files[f] + '8'], ['b', 'p', files[f] + '7']].forEach(([c, t, sq]) => {
        const obj = makePiece(t, c === 'w');
        const p = sqPos(sq); obj.position.set(p.x, 0.04, p.z);
        obj.rotation.y = (rnd() - 0.5) * 0.5;
        pieces[c + t + sq] = { obj, sq, alive: true };
      });
    }
    hl.forEach((m) => { m.visible = false; });
    captured = { w: 0, b: 0 };
  }
  let captured = { w: 0, b: 0 };
  setupStart();

  // Camera
  const camera = new T.PerspectiveCamera(mode === 'hero' ? 34 : 36.5, W / H, 0.1, 200);
  const look = new T.Vector3(mode === 'hero' ? 0.4 : 0, mode === 'hero' ? 1.9 : 0, mode === 'hero' ? 0.5 : (opts.lookZ || 1.0));
  const camBase = mode === 'hero' ? new T.Vector3(7.5, 4.2, 9.5) : new T.Vector3(0, 25, 15.2);
  camera.position.copy(camBase); camera.lookAt(look);
  if (opts.viewOffsetY) camera.setViewOffset(W, H, 0, opts.viewOffsetY, W, H);

  // Animation helpers
  const tweens = [];
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function tween(ms, fn, done) { tweens.push({ t0: performance.now(), ms, fn, done }); }
  let audio = null;
  function knock(heavy) {
    if (!opts.sound || !opts.sound()) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    audio = audio || new AC(); if (audio.state === 'suspended') audio.resume();
    const ctx = audio, t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * (heavy ? 0.18 : 0.1));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const n = ctx.createBufferSource(); n.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = heavy ? 700 : 1300; bp.Q.value = 1.1;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(heavy ? 1 : 0.75, t); ng.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.18 : 0.1));
    n.connect(bp); bp.connect(ng); ng.connect(ctx.destination);
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(heavy ? 170 : 260, t); o.frequency.exponentialRampToValueAtTime(heavy ? 90 : 180, t + 0.12);
    const og = ctx.createGain(); og.gain.setValueAtTime(heavy ? 0.5 : 0.28, t); og.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.22 : 0.12));
    o.connect(og); og.connect(ctx.destination);
    n.start(t); o.start(t); n.stop(t + 0.25); o.stop(t + 0.25);
  }
  function move(from, to, done) {
    const id = Object.keys(pieces).find((k) => pieces[k].alive && pieces[k].sq === from);
    if (!id) { if (done) done(); return; }
    const capId = Object.keys(pieces).find((k) => pieces[k].alive && pieces[k].sq === to);
    const p = pieces[id], a = sqPos(from), b = sqPos(to);
    hl[0].position.x = a.x; hl[0].position.z = a.z; hl[1].position.x = b.x; hl[1].position.z = b.z; hl.forEach((m) => { m.visible = true; });
    const lift = 0.45;
    tween(160, (t) => { p.obj.position.y = 0.04 + lift * ease(t); }, () => {
      tween(460, (t) => {
        const e = ease(t);
        p.obj.position.x = a.x + (b.x - a.x) * e; p.obj.position.z = a.z + (b.z - a.z) * e;
        p.obj.position.y = 0.04 + lift + Math.sin(e * Math.PI) * 0.15;
      }, () => {
        tween(140, (t) => { p.obj.position.y = 0.04 + lift * (1 - t * t); }, () => {
          p.obj.position.y = 0.04; p.sq = to;
          if (capId) {
            const c = pieces[capId]; c.alive = false; c.sq = '';
            const side = capId[0] === 'w' ? 1 : -1, k = captured[capId[0]]++;
            const sx = c.obj.position.x, sz = c.obj.position.z;
            const tx = -3.2 + k * 0.72, tz = side * 5.35;
            tween(520, (t) => { const e2 = ease(t); c.obj.position.x = sx + (tx - sx) * e2; c.obj.position.z = sz + (tz - sz) * e2; c.obj.position.y = 0.04 + Math.sin(e2 * Math.PI) * 0.35 - 0.48 * e2; });
          }
          knock(Boolean(capId));
          if (done) setTimeout(done, 380);
        });
      });
    });
  }

  // Pointer parallax
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => { const r = host.getBoundingClientRect(); par.tx = ((e.clientX - r.left) / r.width - 0.5); par.ty = ((e.clientY - r.top) / r.height - 0.5); };
  host.addEventListener('pointermove', onMove);

  let raf = 0, alive = true;
  const t0 = performance.now();
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i], t = Math.min(1, (now - tw.t0) / tw.ms);
      tw.fn(t);
      if (t >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
    }
    par.x += (par.tx - par.x) * 0.06; par.y += (par.ty - par.y) * 0.06;
    if (mode === 'hero') {
      const a = 0.5 + Math.sin((now - t0) / 1000 * 0.18) * 0.2 + par.x * 0.15;
      camera.position.set(Math.sin(a) * 12, 3.6 - par.y * 0.8, Math.cos(a) * 12 + 2);
    } else {
      camera.position.set(camBase.x + par.x * 1.6, camBase.y - par.y * 0.8, camBase.z + par.y * 0.6);
    }
    if (fire) fire.intensity = fireBase * (0.82 + 0.1 * Math.sin(now / 90) + 0.08 * Math.sin(now / 37 + 1.3) + 0.06 * Math.sin(now / 213));
    if (window.__onFrame) window.__onFrame(now);
    if (opts.cam) { camera.fov = opts.cam.fov; camera.updateProjectionMatrix(); camera.position.set(...opts.cam.pos); look.set(...opts.cam.look); }
    camera.lookAt(look);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    renderer,
    move,
    reset: setupStart,
    playSequence(moves, done) {
      let i = 0;
      const next = () => { if (i >= moves.length || !alive) { if (done) done(); return; } const m = moves[i++]; if (opts.onMove) opts.onMove(m[2]); move(m[0], m[1], next); };
      next();
    },
    dispose() { alive = false; cancelAnimationFrame(raf); host.removeEventListener('pointermove', onMove); renderer.dispose(); renderer.forceContextLoss(); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); }
  };
}

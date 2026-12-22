// Procedural cached CanvasTexture generator (256x256, lightweight, zero external assets)

export function createTexturePack(THREE) {
  const cache = new Map();

  function makeCanvas(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return { canvas, ctx: canvas.getContext('2d') };
  }

  function finalize(canvas, { repeatX = 1, repeatY = 1, srgb = false, anisotropy = 4 } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = anisotropy;
    if (srgb && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function cloneRepeat(baseTex, rx, ry) {
    const key = `${baseTex.uuid}:${rx.toFixed(2)}:${ry.toFixed(2)}`;
    if (cache.has(key)) return cache.get(key);
    const t = baseTex.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    cache.set(key, t);
    return t;
  }

  // Deterministic pseudo-random helper for repeatable weathering
  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  function buildMetalWall() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#47525e';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#b8b8b8';
    rgh.ctx.fillRect(0, 0, S, S);

    // Subtle vertical grime streaks
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(hash(i) * S);
      const w = 1 + Math.floor(hash(i + 7) * 6);
      const h = 40 + Math.floor(hash(i + 13) * 180);
      const y = Math.floor(hash(i + 23) * (S - h));
      const dark = hash(i + 31) > 0.4;
      col.ctx.fillStyle = dark ? 'rgba(18, 22, 28, 0.14)' : 'rgba(140, 155, 170, 0.08)';
      col.ctx.fillRect(x, y, w, h);
      rgh.ctx.fillStyle = dark ? 'rgba(230,230,230,0.22)' : 'rgba(110,110,110,0.18)';
      rgh.ctx.fillRect(x, y, w, h);
    }

    // Panel seams (2x2 plates)
    for (const pos of [0, 128]) {
      col.ctx.fillStyle = '#232a32';
      col.ctx.fillRect(pos, 0, 3, S);
      col.ctx.fillRect(0, pos, S, 3);
      bmp.ctx.fillStyle = '#383838';
      bmp.ctx.fillRect(pos, 0, 3, S);
      bmp.ctx.fillRect(0, pos, S, 3);
    }

    // Rivets along seams
    for (const base of [0, 128]) {
      for (let t = 14; t < S; t += 24) {
        for (const [rx, ry] of [[base + 10, t], [base + 120, t], [t, base + 10], [t, base + 120]]) {
          col.ctx.fillStyle = '#606d7b';
          col.ctx.fillRect(rx - 2, ry - 2, 4, 4);
          bmp.ctx.fillStyle = '#dcdcdc';
          bmp.ctx.fillRect(rx - 2, ry - 2, 4, 4);
          rgh.ctx.fillStyle = '#686868';
          rgh.ctx.fillRect(rx - 2, ry - 2, 4, 4);
        }
      }
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  function buildDeckFloor() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#262f39';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#707070';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#a0a0a0';
    rgh.ctx.fillRect(0, 0, S, S);

    // Diamond-plate bumps
    for (let y = 8; y < S; y += 16) {
      for (let x = 8; x < S; x += 16) {
        const alt = ((x + y) / 16) % 2 === 0;
        col.ctx.save();
        col.ctx.translate(x, y);
        col.ctx.rotate(alt ? 0.785 : -0.785);
        col.ctx.fillStyle = 'rgba(130, 150, 172, 0.22)';
        col.ctx.fillRect(-4, -1.3, 8, 2.6);
        col.ctx.restore();

        bmp.ctx.save();
        bmp.ctx.translate(x, y);
        bmp.ctx.rotate(alt ? 0.785 : -0.785);
        bmp.ctx.fillStyle = '#d4d4d4';
        bmp.ctx.fillRect(-4, -1.3, 8, 2.6);
        bmp.ctx.restore();
      }
    }

    // Wet rain puddle patches (lower roughness = specular reflections from flashlight/moon)
    for (let i = 0; i < 10; i++) {
      const px = hash(i * 3.1) * S;
      const py = hash(i * 5.7) * S;
      const pr = 18 + hash(i * 9.3) * 34;
      const g = rgh.ctx.createRadialGradient(px, py, 2, px, py, pr);
      g.addColorStop(0, 'rgba(28, 28, 28, 0.72)');
      g.addColorStop(1, 'rgba(120, 120, 120, 0)');
      rgh.ctx.fillStyle = g;
      rgh.ctx.beginPath();
      rgh.ctx.arc(px, py, pr, 0, Math.PI * 2);
      rgh.ctx.fill();

      const cg = col.ctx.createRadialGradient(px, py, 2, px, py, pr);
      cg.addColorStop(0, 'rgba(10, 16, 24, 0.35)');
      cg.addColorStop(1, 'rgba(10, 16, 24, 0)');
      col.ctx.fillStyle = cg;
      col.ctx.beginPath();
      col.ctx.arc(px, py, pr, 0, Math.PI * 2);
      col.ctx.fill();
    }

    // Subtle plate grid
    col.ctx.strokeStyle = 'rgba(12, 16, 22, 0.65)';
    col.ctx.lineWidth = 2;
    col.ctx.strokeRect(1, 1, S - 2, S - 2);
    bmp.ctx.strokeStyle = '#303030';
    bmp.ctx.lineWidth = 2;
    bmp.ctx.strokeRect(1, 1, S - 2, S - 2);

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  function buildInteriorFloor() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#303841';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#9c9c9c';
    rgh.ctx.fillRect(0, 0, S, S);

    // 4x4 dark industrial floor tiles with subtle grated center band
    for (let y = 0; y < S; y += 64) {
      for (let x = 0; x < S; x += 64) {
        const shade = (hash(x * 0.13 + y * 0.37) - 0.5) * 14;
        col.ctx.fillStyle = `rgb(${48 + shade}, ${56 + shade}, ${65 + shade})`;
        col.ctx.fillRect(x + 2, y + 2, 60, 60);
        rgh.ctx.fillStyle = shade > 0 ? '#7f7f7f' : '#b2b2b2';
        rgh.ctx.fillRect(x + 2, y + 2, 60, 60);
        bmp.ctx.strokeStyle = '#303030';
        bmp.ctx.lineWidth = 2;
        bmp.ctx.strokeRect(x + 1, y + 1, 62, 62);
        // Corner bolts
        for (const [bx, by] of [[x + 7, y + 7], [x + 57, y + 7], [x + 7, y + 57], [x + 57, y + 57]]) {
          bmp.ctx.fillStyle = '#dcdcdc';
          bmp.ctx.fillRect(bx - 2, by - 2, 4, 4);
        }
      }
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  function buildContainer() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);

    // Neutral light grey so material.color tints each container cleanly
    col.ctx.fillStyle = '#c8ced4';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);

    // Corrugated steel ribs
    for (let x = 0; x < S; x += 16) {
      col.ctx.fillStyle = 'rgba(255,255,255,0.14)';
      col.ctx.fillRect(x, 0, 5, S);
      col.ctx.fillStyle = 'rgba(0,0,0,0.22)';
      col.ctx.fillRect(x + 8, 0, 5, S);

      bmp.ctx.fillStyle = '#dadada';
      bmp.ctx.fillRect(x, 0, 6, S);
      bmp.ctx.fillStyle = '#383838';
      bmp.ctx.fillRect(x + 8, 0, 6, S);
    }

    // Horizontal top/bottom structural frame rails
    col.ctx.fillStyle = 'rgba(20, 24, 30, 0.35)';
    col.ctx.fillRect(0, 0, S, 16);
    col.ctx.fillRect(0, S - 16, S, 16);
    col.ctx.fillRect(0, 0, 12, S);
    col.ctx.fillRect(S - 12, 0, 12, S);

    // Bottom wear/rust speckle
    for (let i = 0; i < 65; i++) {
      const rx = hash(i * 4.3) * S;
      const ry = S - 4 - hash(i * 8.1) * 42;
      col.ctx.fillStyle = 'rgba(72, 38, 22, 0.25)';
      col.ctx.fillRect(rx, ry, 4 + hash(i) * 10, 3 + hash(i + 2) * 8);
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
    };
  }

  function buildCrate() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);

    col.ctx.fillStyle = '#7c603f';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);

    // Slatted wood planks
    for (let y = 0; y < S; y += 32) {
      const shade = (hash(y) - 0.5) * 18;
      col.ctx.fillStyle = `rgb(${124 + shade}, ${96 + shade * 0.8}, ${63 + shade * 0.6})`;
      col.ctx.fillRect(0, y + 2, S, 28);
      col.ctx.fillStyle = '#3d2c1b';
      col.ctx.fillRect(0, y, S, 2);
      bmp.ctx.fillStyle = '#323232';
      bmp.ctx.fillRect(0, y, S, 3);
    }

    // Diagonal brace & border frame
    col.ctx.strokeStyle = '#5a432a';
    col.ctx.lineWidth = 22;
    col.ctx.strokeRect(11, 11, S - 22, S - 22);
    col.ctx.beginPath();
    col.ctx.moveTo(20, 20);
    col.ctx.lineTo(S - 20, S - 20);
    col.ctx.stroke();

    bmp.ctx.strokeStyle = '#c8c8c8';
    bmp.ctx.lineWidth = 20;
    bmp.ctx.strokeRect(10, 10, S - 20, S - 20);
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(20, 20);
    bmp.ctx.lineTo(S - 20, S - 20);
    bmp.ctx.stroke();

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
    };
  }

  function buildHazard() {
    const S = 128;
    const col = makeCanvas(S);
    col.ctx.fillStyle = '#181a1e';
    col.ctx.fillRect(0, 0, S, S);
    col.ctx.fillStyle = '#e0a21e';
    for (let i = -S; i < S * 2; i += 32) {
      col.ctx.beginPath();
      col.ctx.moveTo(i, 0);
      col.ctx.lineTo(i + 16, 0);
      col.ctx.lineTo(i + 16 - S, S);
      col.ctx.lineTo(i - S, S);
      col.ctx.closePath();
      col.ctx.fill();
    }
    return { map: finalize(col.canvas, { srgb: true }) };
  }

  function buildDuct() {
    const S = 128;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    col.ctx.fillStyle = '#47535e';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    // Louver vent slats
    for (let y = 10; y < S; y += 16) {
      col.ctx.fillStyle = '#1f262e';
      col.ctx.fillRect(8, y, S - 16, 6);
      col.ctx.fillStyle = '#62717f';
      col.ctx.fillRect(8, y + 6, S - 16, 3);
      bmp.ctx.fillStyle = '#262626';
      bmp.ctx.fillRect(8, y, S - 16, 6);
      bmp.ctx.fillStyle = '#d0d0d0';
      bmp.ctx.fillRect(8, y + 6, S - 16, 3);
    }
    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
    };
  }

  function buildWireMesh() {
    const S = 128;
    const col = makeCanvas(S);
    col.ctx.clearRect(0, 0, S, S);
    col.ctx.strokeStyle = 'rgba(150, 168, 186, 0.85)';
    col.ctx.lineWidth = 3;
    for (let i = -S; i < S * 2; i += 24) {
      col.ctx.beginPath();
      col.ctx.moveTo(i, 0);
      col.ctx.lineTo(i + S, S);
      col.ctx.stroke();
      col.ctx.beginPath();
      col.ctx.moveTo(i + S, 0);
      col.ctx.lineTo(i, S);
      col.ctx.stroke();
    }
    col.ctx.strokeStyle = 'rgba(92, 108, 124, 0.95)';
    col.ctx.lineWidth = 8;
    col.ctx.strokeRect(0, 0, S, S);
    return { map: finalize(col.canvas, { srgb: true }) };
  }

  function buildRustWall() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);
    col.ctx.fillStyle = '#384148';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#c8c8c8';
    rgh.ctx.fillRect(0, 0, S, S);

    // Rust & damp seepage stains along lower & top edges
    for (let i = 0; i < 65; i++) {
      const x = Math.floor(hash(i * 3.3) * S);
      const w = 6 + Math.floor(hash(i * 5.9) * 20);
      const h = 30 + Math.floor(hash(i * 7.1) * 140);
      const fromTop = hash(i * 11.3) > 0.55;
      const y = fromTop ? 0 : S - h;
      const g = col.ctx.createLinearGradient(0, fromTop ? 0 : S, 0, fromTop ? h : S - h);
      g.addColorStop(0, hash(i * 2.1) > 0.35 ? 'rgba(92, 46, 26, 0.55)' : 'rgba(20, 28, 30, 0.5)');
      g.addColorStop(1, 'rgba(60, 36, 24, 0)');
      col.ctx.fillStyle = g;
      col.ctx.fillRect(x, y, w, h);
    }
    // Panel seams & rivets
    for (const pos of [0, 128]) {
      col.ctx.fillStyle = '#1b2024';
      col.ctx.fillRect(pos, 0, 4, S);
      col.ctx.fillRect(0, pos, S, 4);
      bmp.ctx.fillStyle = '#2e2e2e';
      bmp.ctx.fillRect(pos, 0, 4, S);
      bmp.ctx.fillRect(0, pos, S, 4);
    }
    for (const base of [0, 128]) {
      for (let t = 16; t < S; t += 28) {
        for (const [rx, ry] of [[base + 10, t], [base + 118, t]]) {
          col.ctx.fillStyle = '#55606a';
          col.ctx.fillRect(rx - 2, ry - 2, 4, 4);
          bmp.ctx.fillStyle = '#dcdcdc';
          bmp.ctx.fillRect(rx - 2, ry - 2, 4, 4);
          rgh.ctx.fillStyle = '#686868';
          rgh.ctx.fillRect(rx - 2, ry - 2, 4, 4);
        }
      }
    }
    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  return {
    metalWall: buildMetalWall(),
    rustWall: buildRustWall(),
    wireMesh: buildWireMesh(),
    deckFloor: buildDeckFloor(),
    interiorFloor: buildInteriorFloor(),
    container: buildContainer(),
    crate: buildCrate(),
    hazard: buildHazard(),
    duct: buildDuct(),
    cloneRepeat,
  };
}

// Cached procedural textures exclusively for character models (player & enemies)
let cachedCharPack = null;
export function createCharacterTexturePack(THREE) {
  if (cachedCharPack) return cachedCharPack;

  function makeCanvas(size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return { canvas, ctx: canvas.getContext('2d') };
  }

  function finalize(canvas, { repeatX = 1, repeatY = 1, srgb = false } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    if (srgb && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  // 1. Tactical uniform fabric (weave, seams, pockets, folds, hem grime)
  function buildFabric() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#c8ced4';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#dcdcdc'; // matte fabric base
    rgh.ctx.fillRect(0, 0, S, S);

    // Fine ripstop weave
    for (let y = 0; y < S; y += 4) {
      col.ctx.fillStyle = y % 16 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.04)';
      col.ctx.fillRect(0, y, S, 1);
      bmp.ctx.fillStyle = y % 16 === 0 ? '#9c9c9c' : '#747474';
      bmp.ctx.fillRect(0, y, S, 1);
    }
    for (let x = 0; x < S; x += 4) {
      col.ctx.fillStyle = x % 16 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.03)';
      col.ctx.fillRect(x, 0, 1, S);
      bmp.ctx.fillStyle = x % 16 === 0 ? '#989898' : '#767676';
      bmp.ctx.fillRect(x, 0, 1, S);
    }

    // Soft cloth folds
    for (let i = 0; i < 6; i++) {
      const y = 26 + i * 38;
      const g = bmp.ctx.createLinearGradient(0, y - 12, 0, y + 12);
      g.addColorStop(0, 'rgba(128,128,128,0)');
      g.addColorStop(0.5, 'rgba(40,40,40,0.28)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      bmp.ctx.fillStyle = g;
      bmp.ctx.fillRect(0, y - 12, S, 24);
    }

    // Seams & tactical pocket flaps
    col.ctx.strokeStyle = 'rgba(20, 24, 28, 0.45)';
    col.ctx.lineWidth = 3;
    col.ctx.strokeRect(18, 18, S - 36, S - 36);
    for (const px of [34, 152]) {
      col.ctx.fillStyle = 'rgba(0,0,0,0.12)';
      col.ctx.fillRect(px, 118, 70, 56);
      col.ctx.strokeStyle = 'rgba(20,24,28,0.5)';
      col.ctx.lineWidth = 2;
      col.ctx.strokeRect(px, 118, 70, 56);
      col.ctx.fillRect(px, 134, 70, 2);
      bmp.ctx.strokeStyle = '#d4d4d4';
      bmp.ctx.strokeRect(px, 118, 70, 56);
    }

    // Oil/grime near lower hem
    const grime = col.ctx.createLinearGradient(0, S * 0.68, 0, S);
    grime.addColorStop(0, 'rgba(30, 28, 22, 0)');
    grime.addColorStop(1, 'rgba(22, 20, 16, 0.36)');
    col.ctx.fillStyle = grime;
    col.ctx.fillRect(0, S * 0.68, S, S * 0.32);
    for (let i = 0; i < 32; i++) {
      const gx = hash(i * 3.7) * S;
      const gy = S * 0.65 + hash(i * 7.3) * S * 0.35;
      const gr = 4 + hash(i * 11.1) * 12;
      col.ctx.fillStyle = 'rgba(24, 20, 16, 0.22)';
      col.ctx.beginPath();
      col.ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      col.ctx.fill();
      rgh.ctx.fillStyle = 'rgba(130, 130, 130, 0.25)';
      rgh.ctx.beginPath();
      rgh.ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      rgh.ctx.fill();
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  // 2. Kevlar / brushed metal armor plates, nylon straps & rivets
  function buildKevlarArmor() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#38434f';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#9a9a9a';
    rgh.ctx.fillRect(0, 0, S, S);

    // Diagonal kevlar micro-weave
    for (let y = 0; y < S; y += 8) {
      for (let x = 0; x < S; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        col.ctx.fillStyle = alt ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
        col.ctx.fillRect(x, y, 6, 4);
        bmp.ctx.fillStyle = alt ? '#a8a8a8' : '#5c5c5c';
        bmp.ctx.fillRect(x, y, 6, 4);
      }
    }

    // Horizontal nylon webbing straps
    for (const sy of [64, 168]) {
      col.ctx.fillStyle = '#1f252c';
      col.ctx.fillRect(0, sy, S, 22);
      rgh.ctx.fillStyle = '#e0e0e0';
      rgh.ctx.fillRect(0, sy, S, 22);
      bmp.ctx.fillStyle = '#c0c0c0';
      bmp.ctx.fillRect(0, sy, S, 22);
    }

    // Metallic edge wear & corner rivets
    col.ctx.strokeStyle = 'rgba(180, 198, 214, 0.36)';
    col.ctx.lineWidth = 6;
    col.ctx.strokeRect(3, 3, S - 6, S - 6);
    rgh.ctx.strokeStyle = '#505050';
    rgh.ctx.lineWidth = 8;
    rgh.ctx.strokeRect(4, 4, S - 8, S - 8);
    for (const [rx, ry] of [[20, 20], [236, 20], [20, 236], [236, 236], [128, 20], [128, 236]]) {
      col.ctx.fillStyle = '#9aa8b8';
      col.ctx.beginPath();
      col.ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      col.ctx.fill();
      bmp.ctx.fillStyle = '#f0f0f0';
      bmp.ctx.beginPath();
      bmp.ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      bmp.ctx.fill();
      rgh.ctx.fillStyle = '#383838';
      rgh.ctx.beginPath();
      rgh.ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      rgh.ctx.fill();
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  // 3. Helmet / head casing (scratches, ID stripe, side vents)
  function buildHelmet() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#b8c0c8';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#888888';
    rgh.ctx.fillRect(0, 0, S, S);

    // Subtle ID stripe across top/center
    col.ctx.fillStyle = 'rgba(42, 52, 64, 0.35)';
    col.ctx.fillRect(0, 108, S, 24);
    // Scratches
    for (let i = 0; i < 42; i++) {
      const x1 = hash(i * 2.9) * S;
      const y1 = hash(i * 5.3) * S;
      const len = 8 + hash(i * 9.7) * 28;
      const ang = hash(i * 1.7) * Math.PI;
      col.ctx.strokeStyle = 'rgba(235, 242, 248, 0.28)';
      col.ctx.lineWidth = 1.2;
      col.ctx.beginPath();
      col.ctx.moveTo(x1, y1);
      col.ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
      col.ctx.stroke();
      bmp.ctx.strokeStyle = '#383838';
      bmp.ctx.beginPath();
      bmp.ctx.moveTo(x1, y1);
      bmp.ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
      bmp.ctx.stroke();
    }
    // Vent notches
    for (let i = 0; i < 4; i++) {
      col.ctx.fillStyle = 'rgba(18, 22, 26, 0.55)';
      col.ctx.fillRect(28 + i * 16, 152, 8, 24);
      bmp.ctx.fillStyle = '#202020';
      bmp.ctx.fillRect(28 + i * 16, 152, 8, 24);
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  // 4. Boots & gloves (dark leather/rubber, tread ridges, faint dust/damp sheen)
  function buildBoots() {
    const S = 128;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#202328';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#b4b4b4';
    rgh.ctx.fillRect(0, 0, S, S);

    // Sole tread ridges
    for (let y = 0; y < S; y += 12) {
      col.ctx.fillStyle = y > S * 0.6 ? '#2b2824' : '#181a1e';
      col.ctx.fillRect(0, y, S, 5);
      bmp.ctx.fillStyle = '#c8c8c8';
      bmp.ctx.fillRect(0, y, S, 5);
    }
    // Damp specular patches
    for (let i = 0; i < 8; i++) {
      const x = hash(i * 4.1) * S;
      const y = hash(i * 6.7) * S;
      rgh.ctx.fillStyle = 'rgba(70,70,70,0.4)';
      rgh.ctx.beginPath();
      rgh.ctx.arc(x, y, 10 + hash(i) * 14, 0, Math.PI * 2);
      rgh.ctx.fill();
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  // 5. Organic chitin texture for parasite carapace
  function buildParasiteShell() {
    const S = 128;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    col.ctx.fillStyle = '#334238';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 18) {
      col.ctx.fillStyle = 'rgba(10,16,12,0.45)';
      col.ctx.fillRect(0, y, S, 4);
      bmp.ctx.fillStyle = '#303030';
      bmp.ctx.fillRect(0, y, S, 4);
      col.ctx.fillStyle = 'rgba(110,145,115,0.22)';
      col.ctx.fillRect(0, y + 6, S, 5);
      bmp.ctx.fillStyle = '#d4d4d4';
      bmp.ctx.fillRect(0, y + 6, S, 5);
    }
    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
    };
  }

  // 6. Cold Fear crimson-red padded flotation / life vest
  function buildRedVest() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#9e2024';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#787878';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#9a9a9a';
    rgh.ctx.fillRect(0, 0, S, S);

    // Horizontal ribbed buoyancy baffles
    for (let y = 0; y < S; y += 36) {
      const g = col.ctx.createLinearGradient(0, y, 0, y + 36);
      g.addColorStop(0, '#78161a');
      g.addColorStop(0.5, '#c42d31');
      g.addColorStop(1, '#6f1417');
      col.ctx.fillStyle = g;
      col.ctx.fillRect(0, y, S, 36);

      const bg = bmp.ctx.createLinearGradient(0, y, 0, y + 36);
      bg.addColorStop(0, '#383838');
      bg.addColorStop(0.5, '#dedede');
      bg.addColorStop(1, '#383838');
      bmp.ctx.fillStyle = bg;
      bmp.ctx.fillRect(0, y, S, 36);
    }
    // Dark nylon buckle straps & reflective strips
    for (const sy of [66, 174]) {
      col.ctx.fillStyle = '#1b1e23';
      col.ctx.fillRect(0, sy, S, 18);
      rgh.ctx.fillStyle = '#dcdcdc';
      rgh.ctx.fillRect(0, sy, S, 18);
      col.ctx.fillStyle = '#9aa6b2';
      col.ctx.fillRect(108, sy + 2, 40, 14);
      rgh.ctx.fillStyle = '#404040';
      rgh.ctx.fillRect(108, sy + 2, 40, 14);
    }
    // Subtle weathering/salt wear
    for (let i = 0; i < 36; i++) {
      col.ctx.fillStyle = 'rgba(20, 12, 12, 0.16)';
      col.ctx.fillRect(hash(i * 3.1) * S, hash(i * 6.3) * S, 8 + hash(i) * 18, 4 + hash(i + 5) * 10);
    }
    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  // 7. Layered dirty-blond / dark-chestnut hair strands
  function buildHair() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    col.ctx.fillStyle = '#4a3826';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 190; i++) {
      const x = hash(i * 1.9) * S;
      const w = 1 + hash(i * 4.7) * 3;
      const bright = hash(i * 8.3);
      col.ctx.fillStyle = bright > 0.65 ? '#755a3b' : bright > 0.3 ? '#56412b' : '#2e2216';
      col.ctx.fillRect(x, 0, w, S);
      bmp.ctx.fillStyle = bright > 0.5 ? '#c4c4c4' : '#4a4a4a';
      bmp.ctx.fillRect(x, 0, w, S);
    }
    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
    };
  }

  // 8. Soft natural skin texture (warm tone, slight subtle cheek/jaw shading)
  function buildSkin() {
    const S = 128;
    const col = makeCanvas(S);
    col.ctx.fillStyle = '#d8b092';
    col.ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) {
      const x = hash(i * 3.7) * S;
      const y = hash(i * 7.1) * S;
      const r = 6 + hash(i * 9.3) * 14;
      col.ctx.fillStyle = hash(i) > 0.5 ? 'rgba(186, 132, 102, 0.08)' : 'rgba(240, 210, 185, 0.07)';
      col.ctx.beginPath();
      col.ctx.arc(x, y, r, 0, Math.PI * 2);
      col.ctx.fill();
    }
    return { map: finalize(col.canvas, { srgb: true }) };
  }

  cachedCharPack = {
    fabric: buildFabric(),
    kevlarArmor: buildKevlarArmor(),
    helmet: buildHelmet(),
    boots: buildBoots(),
    parasiteShell: buildParasiteShell(),
    redVest: buildRedVest(),
    hair: buildHair(),
    skin: buildSkin(),
  };
  return cachedCharPack;
}

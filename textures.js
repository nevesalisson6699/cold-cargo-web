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

  return {
    metalWall: buildMetalWall(),
    deckFloor: buildDeckFloor(),
    interiorFloor: buildInteriorFloor(),
    container: buildContainer(),
    crate: buildCrate(),
    hazard: buildHazard(),
    duct: buildDuct(),
    cloneRepeat,
  };
}

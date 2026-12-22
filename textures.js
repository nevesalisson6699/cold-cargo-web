// Procedural cached CanvasTexture generator (512x512 crisp ship surfaces, zero external assets)

export function createTexturePack(THREE, maxAnisotropy = 4) {
  const cache = new Map();
  const aniso = Math.max(1, Math.min(4, maxAnisotropy || 4));

  function makeCanvas(size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return { canvas, ctx: canvas.getContext('2d') };
  }

  function finalize(canvas, { repeatX = 1, repeatY = 1, srgb = false, anisotropy = aniso } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = Math.min(4, anisotropy || aniso);
    if (srgb && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function cloneRepeat(baseTex, rx, ry) {
    const key = `${baseTex.uuid}:${rx.toFixed(2)}:${ry.toFixed(2)}`;
    if (cache.has(key)) return cache.get(key);
    const t = baseTex.clone();
    t.repeat.set(rx, ry);
    t.anisotropy = aniso;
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
    const S = 512;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#3f4a55';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#c8c8c8';
    rgh.ctx.fillRect(0, 0, S, S);

    // Subtle per-plate variation (4x4 steel plates) + corner grime vignette
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const px = gx * 128;
        const py = gy * 128;
        const shade = (hash(gx * 7.1 + gy * 13.7) - 0.5) * 16;
        col.ctx.fillStyle = `rgb(${63 + shade}, ${74 + shade}, ${85 + shade})`;
        col.ctx.fillRect(px + 3, py + 3, 122, 122);
        const cg = col.ctx.createRadialGradient(px + 64, py + 64, 34, px + 64, py + 64, 88);
        cg.addColorStop(0, 'rgba(10, 14, 18, 0)');
        cg.addColorStop(1, 'rgba(10, 14, 18, 0.28)');
        col.ctx.fillStyle = cg;
        col.ctx.fillRect(px + 3, py + 3, 122, 122);
      }
    }

    // Fine vertical grime streaks, rust bleeds & metallic brushing
    for (let i = 0; i < 240; i++) {
      const x = Math.floor(hash(i) * S);
      const w = 1 + Math.floor(hash(i + 7) * 5);
      const h = 40 + Math.floor(hash(i + 13) * 260);
      const y = Math.floor(hash(i + 23) * (S - h));
      const dark = hash(i + 31) > 0.35;
      col.ctx.fillStyle = dark ? 'rgba(14, 18, 24, 0.18)' : 'rgba(135, 150, 165, 0.09)';
      col.ctx.fillRect(x, y, w, h);
      rgh.ctx.fillStyle = dark ? 'rgba(235,235,235,0.22)' : 'rgba(116,116,116,0.18)';
      rgh.ctx.fillRect(x, y, w, h);
    }
    for (let i = 0; i < 56; i++) {
      const x = Math.floor(hash(i * 11.1) * S);
      const y = [0, 128, 256, 384][i % 4] + 8;
      const len = 18 + Math.floor(hash(i * 5.3) * 56);
      const rg = col.ctx.createLinearGradient(0, y, 0, y + len);
      rg.addColorStop(0, 'rgba(102, 46, 22, 0.36)');
      rg.addColorStop(1, 'rgba(102, 46, 22, 0)');
      col.ctx.fillStyle = rg;
      col.ctx.fillRect(x, y, 3 + Math.floor(hash(i) * 4), len);
      rgh.ctx.fillStyle = 'rgba(238, 238, 238, 0.55)';
      rgh.ctx.fillRect(x, y, 4, len * 0.8);
    }

    // Fine diagonal scratches (with bright metallic specular roughness)
    col.ctx.strokeStyle = 'rgba(190, 206, 220, 0.22)';
    bmp.ctx.strokeStyle = '#424242';
    rgh.ctx.strokeStyle = '#545454';
    for (let i = 0; i < 48; i++) {
      const sx = hash(i * 4.7) * S;
      const sy = hash(i * 9.1) * S;
      const len = 14 + hash(i * 2.3) * 34;
      const ang = (hash(i * 6.9) - 0.5) * 1.4;
      for (const c of [col.ctx, bmp.ctx, rgh.ctx]) {
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        c.stroke();
      }
    }

    // Crisp beveled plate seams (4x4 grid)
    for (const pos of [0, 128, 256, 384]) {
      col.ctx.fillStyle = '#1b2128';
      col.ctx.fillRect(pos, 0, 4, S);
      col.ctx.fillRect(0, pos, S, 4);
      col.ctx.fillStyle = 'rgba(160, 178, 196, 0.22)';
      col.ctx.fillRect(pos + 4, 0, 2, S);
      col.ctx.fillRect(0, pos + 4, S, 2);
      bmp.ctx.fillStyle = '#242424';
      bmp.ctx.fillRect(pos, 0, 4, S);
      bmp.ctx.fillRect(0, pos, S, 4);
      bmp.ctx.fillStyle = '#b4b4b4';
      bmp.ctx.fillRect(pos + 4, 0, 2, S);
      bmp.ctx.fillRect(0, pos + 4, S, 2);
    }

    // Crisp rivets along every plate border
    for (const base of [0, 128, 256, 384]) {
      for (let t = 18; t < 120; t += 24) {
        for (const p of [0, 128, 256, 384]) {
          for (const [rx, ry] of [[base + 11, p + t], [base + 119, p + t], [p + t, base + 11], [p + t, base + 119]]) {
            col.ctx.fillStyle = '#20262e';
            col.ctx.fillRect(rx - 2, ry - 2, 5, 5);
            col.ctx.fillStyle = '#6f7d8b';
            col.ctx.fillRect(rx - 1, ry - 1, 3, 3);
            bmp.ctx.fillStyle = '#ececec';
            bmp.ctx.fillRect(rx - 2, ry - 2, 4, 4);
            rgh.ctx.fillStyle = '#626262';
            rgh.ctx.fillRect(rx - 2, ry - 2, 4, 4);
          }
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
    const S = 512;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#222b34';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#6e6e6e';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#acacac';
    rgh.ctx.fillRect(0, 0, S, S);

    // Crisp diamond-plate tread lugs
    for (let y = 10; y < S; y += 20) {
      for (let x = 10; x < S; x += 20) {
        const alt = ((x + y) / 20) % 2 === 0;
        col.ctx.save();
        col.ctx.translate(x, y);
        col.ctx.rotate(alt ? 0.785 : -0.785);
        col.ctx.fillStyle = 'rgba(130, 148, 168, 0.28)';
        col.ctx.fillRect(-5, -1.5, 10, 3);
        col.ctx.restore();

        bmp.ctx.save();
        bmp.ctx.translate(x, y);
        bmp.ctx.rotate(alt ? 0.785 : -0.785);
        bmp.ctx.fillStyle = '#e0e0e0';
        bmp.ctx.fillRect(-5, -1.5, 10, 3);
        bmp.ctx.restore();
      }
    }

    // Wet rain puddle patches (subtle dark specular reflections)
    for (let i = 0; i < 16; i++) {
      const px = hash(i * 3.1) * S;
      const py = hash(i * 5.7) * S;
      const pr = 28 + hash(i * 9.3) * 58;
      const g = rgh.ctx.createRadialGradient(px, py, 4, px, py, pr);
      g.addColorStop(0, 'rgba(34, 34, 34, 0.65)');
      g.addColorStop(1, 'rgba(140, 140, 140, 0)');
      rgh.ctx.fillStyle = g;
      rgh.ctx.beginPath();
      rgh.ctx.arc(px, py, pr, 0, Math.PI * 2);
      rgh.ctx.fill();

      const cg = col.ctx.createRadialGradient(px, py, 4, px, py, pr);
      cg.addColorStop(0, 'rgba(8, 14, 22, 0.34)');
      cg.addColorStop(1, 'rgba(8, 14, 22, 0)');
      col.ctx.fillStyle = cg;
      col.ctx.beginPath();
      col.ctx.arc(px, py, pr, 0, Math.PI * 2);
      col.ctx.fill();
    }

    // Crisp bolted steel deck plates (2x2) + matte rust/dirt & seam grime
    for (let i = 0; i < 18; i++) {
      const dx = hash(i * 6.1) * S;
      const dy = hash(i * 8.9) * S;
      const dr = 14 + hash(i * 2.7) * 34;
      const rg = col.ctx.createRadialGradient(dx, dy, 2, dx, dy, dr);
      rg.addColorStop(0, 'rgba(84, 42, 22, 0.32)');
      rg.addColorStop(1, 'rgba(84, 42, 22, 0)');
      col.ctx.fillStyle = rg;
      col.ctx.beginPath();
      col.ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      col.ctx.fill();
      rgh.ctx.fillStyle = 'rgba(232, 232, 232, 0.35)';
      rgh.ctx.beginPath();
      rgh.ctx.arc(dx, dy, dr * 0.72, 0, Math.PI * 2);
      rgh.ctx.fill();
    }
    col.ctx.strokeStyle = 'rgba(175, 192, 208, 0.16)';
    bmp.ctx.strokeStyle = '#3f3f3f';
    rgh.ctx.strokeStyle = '#525252';
    for (let i = 0; i < 36; i++) {
      const sx = hash(i * 3.9 + 5) * S;
      const sy = hash(i * 7.3 + 2) * S;
      const len = 18 + hash(i * 1.9) * 44;
      const ang = hash(i * 4.5) * Math.PI;
      for (const c of [col.ctx, bmp.ctx, rgh.ctx]) {
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        c.stroke();
      }
    }
    for (const pos of [0, 256]) {
      col.ctx.fillStyle = 'rgba(10, 14, 18, 0.45)';
      col.ctx.fillRect(pos, 0, 14, S);
      col.ctx.fillRect(0, pos, S, 14);
      col.ctx.fillStyle = '#11161c';
      col.ctx.fillRect(pos, 0, 5, S);
      col.ctx.fillRect(0, pos, S, 5);
      bmp.ctx.fillStyle = '#202020';
      bmp.ctx.fillRect(pos, 0, 5, S);
      bmp.ctx.fillRect(0, pos, S, 5);
      for (const [bx, by] of [[pos + 16, 16], [pos + 240, 16], [pos + 16, 240], [pos + 240, 240], [pos + 16, 272], [pos + 240, 272], [pos + 16, 496], [pos + 240, 496]]) {
        col.ctx.fillStyle = '#181e24';
        col.ctx.fillRect(bx - 4, by - 4, 8, 8);
        col.ctx.fillStyle = '#6e7e8e';
        col.ctx.fillRect(bx - 3, by - 3, 6, 6);
        bmp.ctx.fillStyle = '#f4f4f4';
        bmp.ctx.fillRect(bx - 3, by - 3, 6, 6);
      }
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  function buildInteriorFloor() {
    const S = 512;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#2c343d';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#b4b4b4';
    rgh.ctx.fillRect(0, 0, S, S);

    // 4x4 bolted industrial plates with corner grime, oil smudges & anti-slip strips
    for (let y = 0; y < S; y += 128) {
      for (let x = 0; x < S; x += 128) {
        const shade = (hash(x * 0.13 + y * 0.37) - 0.5) * 14;
        col.ctx.fillStyle = `rgb(${44 + shade}, ${52 + shade}, ${61 + shade})`;
        col.ctx.fillRect(x + 3, y + 3, 122, 122);
        const cg = col.ctx.createRadialGradient(x + 64, y + 64, 34, x + 64, y + 64, 86);
        cg.addColorStop(0, 'rgba(8, 12, 16, 0)');
        cg.addColorStop(1, 'rgba(8, 12, 16, 0.3)');
        col.ctx.fillStyle = cg;
        col.ctx.fillRect(x + 3, y + 3, 122, 122);
        rgh.ctx.fillStyle = shade > 0 ? '#969696' : '#c8c8c8';
        rgh.ctx.fillRect(x + 3, y + 3, 122, 122);
        bmp.ctx.strokeStyle = '#202020';
        bmp.ctx.lineWidth = 4;
        bmp.ctx.strokeRect(x + 2, y + 2, 124, 124);

        // Micro anti-slip ribs (deeper bump relief)
        for (let ry = y + 20; ry < y + 110; ry += 12) {
          col.ctx.fillStyle = 'rgba(0,0,0,0.16)';
          col.ctx.fillRect(x + 18, ry, 92, 2);
          col.ctx.fillStyle = 'rgba(130,148,166,0.08)';
          col.ctx.fillRect(x + 18, ry + 2, 92, 1);
          bmp.ctx.fillStyle = '#484848';
          bmp.ctx.fillRect(x + 18, ry, 92, 2);
          bmp.ctx.fillStyle = '#c8c8c8';
          bmp.ctx.fillRect(x + 18, ry + 2, 92, 1);
        }

        // Corner bolts
        for (const [bx, by] of [[x + 12, y + 12], [x + 116, y + 12], [x + 12, y + 116], [x + 116, y + 116]]) {
          col.ctx.fillStyle = '#181e24';
          col.ctx.fillRect(bx - 4, by - 4, 8, 8);
          col.ctx.fillStyle = '#6c7a88';
          col.ctx.fillRect(bx - 3, by - 3, 6, 6);
          bmp.ctx.fillStyle = '#f2f2f2';
          bmp.ctx.fillRect(bx - 3, by - 3, 6, 6);
        }
      }
    }
    for (let i = 0; i < 12; i++) {
      const ox = hash(i * 5.1) * S;
      const oy = hash(i * 9.7) * S;
      const or = 12 + hash(i * 3.3) * 26;
      const og = col.ctx.createRadialGradient(ox, oy, 2, ox, oy, or);
      og.addColorStop(0, 'rgba(10, 14, 18, 0.25)');
      og.addColorStop(1, 'rgba(10, 14, 18, 0)');
      col.ctx.fillStyle = og;
      col.ctx.beginPath();
      col.ctx.arc(ox, oy, or, 0, Math.PI * 2);
      col.ctx.fill();
      rgh.ctx.fillStyle = 'rgba(64, 64, 64, 0.48)';
      rgh.ctx.beginPath();
      rgh.ctx.arc(ox, oy, or * 0.72, 0, Math.PI * 2);
      rgh.ctx.fill();
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  function buildContainer() {
    const S = 512;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);

    col.ctx.fillStyle = '#b8bec4';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#b8b8b8';
    rgh.ctx.fillRect(0, 0, S, S);

    for (let x = 0; x < S; x += 32) {
      col.ctx.fillStyle = 'rgba(255,255,255,0.14)';
      col.ctx.fillRect(x, 0, 10, S);
      col.ctx.fillStyle = 'rgba(0,0,0,0.26)';
      col.ctx.fillRect(x + 16, 0, 10, S);
      bmp.ctx.fillStyle = '#e0e0e0';
      bmp.ctx.fillRect(x, 0, 12, S);
      bmp.ctx.fillStyle = '#303030';
      bmp.ctx.fillRect(x + 16, 0, 12, S);
      rgh.ctx.fillStyle = '#686868';
      rgh.ctx.fillRect(x + 2, 0, 4, S);
    }

    col.ctx.fillStyle = 'rgba(18, 22, 28, 0.44)';
    col.ctx.fillRect(0, 0, S, 28);
    col.ctx.fillRect(0, S - 28, S, 28);
    col.ctx.fillRect(0, 0, 20, S);
    col.ctx.fillRect(S - 20, 0, 20, S);

    for (let i = 0; i < 160; i++) {
      const rx = hash(i * 4.3) * S;
      const ry = S - 6 - hash(i * 8.1) * 86;
      const rw = 6 + hash(i) * 16;
      const rh = 4 + hash(i + 2) * 12;
      col.ctx.fillStyle = 'rgba(78, 38, 20, 0.34)';
      col.ctx.fillRect(rx, ry, rw, rh);
      rgh.ctx.fillStyle = 'rgba(236, 236, 236, 0.65)';
      rgh.ctx.fillRect(rx, ry, rw, rh);
    }

    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  function buildCrate() {
    const S = 512;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);

    col.ctx.fillStyle = '#735739';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);

    for (let y = 0; y < S; y += 64) {
      const shade = (hash(y) - 0.5) * 18;
      col.ctx.fillStyle = `rgb(${115 + shade}, ${87 + shade * 0.8}, ${57 + shade * 0.6})`;
      col.ctx.fillRect(0, y + 3, S, 58);
      for (let gy = y + 8; gy < y + 58; gy += 6) {
        col.ctx.fillStyle = 'rgba(38, 26, 14, 0.16)';
        col.ctx.fillRect(0, gy, S, 1);
      }
      col.ctx.fillStyle = '#362616';
      col.ctx.fillRect(0, y, S, 4);
      bmp.ctx.fillStyle = '#282828';
      bmp.ctx.fillRect(0, y, S, 5);
    }

    col.ctx.strokeStyle = '#533d25';
    col.ctx.lineWidth = 40;
    col.ctx.strokeRect(20, 20, S - 40, S - 40);
    col.ctx.beginPath();
    col.ctx.moveTo(36, 36);
    col.ctx.lineTo(S - 36, S - 36);
    col.ctx.stroke();

    bmp.ctx.strokeStyle = '#d0d0d0';
    bmp.ctx.lineWidth = 36;
    bmp.ctx.strokeRect(18, 18, S - 36, S - 36);
    bmp.ctx.beginPath();
    bmp.ctx.moveTo(36, 36);
    bmp.ctx.lineTo(S - 36, S - 36);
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
    const S = 512;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);
    col.ctx.fillStyle = '#353e45';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#9e9e9e';
    rgh.ctx.fillRect(0, 0, S, S);

    // Corner dirt buildup inside every 128x128 panel
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const px = gx * 128;
        const py = gy * 128;
        const cg = col.ctx.createRadialGradient(px + 64, py + 64, 30, px + 64, py + 64, 88);
        cg.addColorStop(0, 'rgba(12, 14, 16, 0)');
        cg.addColorStop(1, 'rgba(12, 14, 16, 0.32)');
        col.ctx.fillStyle = cg;
        col.ctx.fillRect(px, py, 128, 128);
      }
    }

    // Multi-tone rust & damp seepage stains along lower & top edges
    for (let i = 0; i < 160; i++) {
      const x = Math.floor(hash(i * 3.3) * S);
      const w = 6 + Math.floor(hash(i * 5.9) * 28);
      const h = 40 + Math.floor(hash(i * 7.1) * 240);
      const fromTop = hash(i * 11.3) > 0.52;
      const y = fromTop ? 0 : S - h;
      const g = col.ctx.createLinearGradient(0, fromTop ? 0 : S, 0, fromTop ? h : S - h);
      const tone = hash(i * 2.1);
      g.addColorStop(0, tone > 0.55 ? 'rgba(134, 62, 26, 0.36)' : tone > 0.25 ? 'rgba(68, 28, 16, 0.55)' : 'rgba(18, 25, 28, 0.52)');
      g.addColorStop(1, 'rgba(60, 36, 24, 0)');
      col.ctx.fillStyle = g;
      col.ctx.fillRect(x, y, w, h);
      rgh.ctx.fillStyle = 'rgba(240, 240, 240, 0.5)';
      rgh.ctx.fillRect(x, y, w, h * 0.72);
    }

    // Fine pitted flecks & paint chips with deeper bump relief
    for (let i = 0; i < 320; i++) {
      const fx = hash(i * 2.7) * S;
      const fy = hash(i * 6.3) * S;
      const fw = 2 + hash(i) * 6;
      const fh = 2 + hash(i + 5) * 4;
      col.ctx.fillStyle = hash(i + 9) > 0.45 ? 'rgba(72, 34, 20, 0.46)' : 'rgba(22, 26, 30, 0.38)';
      col.ctx.fillRect(fx, fy, fw, fh);
      bmp.ctx.fillStyle = '#383838';
      bmp.ctx.fillRect(fx, fy, fw, fh);
      rgh.ctx.fillStyle = '#f0f0f0';
      rgh.ctx.fillRect(fx, fy, fw, fh);
    }

    // Crisp riveted plate seams (4x4)
    for (const pos of [0, 128, 256, 384]) {
      col.ctx.fillStyle = '#181d21';
      col.ctx.fillRect(pos, 0, 5, S);
      col.ctx.fillRect(0, pos, S, 5);
      bmp.ctx.fillStyle = '#242424';
      bmp.ctx.fillRect(pos, 0, 5, S);
      bmp.ctx.fillRect(0, pos, S, 5);
    }
    for (const base of [0, 128, 256, 384]) {
      for (let t = 18; t < 120; t += 24) {
        for (const p of [0, 128, 256, 384]) {
          for (const [rx, ry] of [[base + 12, p + t], [base + 118, p + t]]) {
            col.ctx.fillStyle = '#55606a';
            col.ctx.fillRect(rx - 2, ry - 2, 4, 4);
            bmp.ctx.fillStyle = '#ececec';
            bmp.ctx.fillRect(rx - 2, ry - 2, 4, 4);
            rgh.ctx.fillStyle = '#626262';
            rgh.ctx.fillRect(rx - 2, ry - 2, 4, 4);
          }
        }
      }
    }
    return {
      map: finalize(col.canvas, { srgb: true }),
      bumpMap: finalize(bmp.canvas),
      roughnessMap: finalize(rgh.canvas),
    };
  }

  function buildMattressFabric() {
    const S = 256;
    const col = makeCanvas(S);
    const bmp = makeCanvas(S);
    const rgh = makeCanvas(S);
    col.ctx.fillStyle = '#596166';
    col.ctx.fillRect(0, 0, S, S);
    bmp.ctx.fillStyle = '#808080';
    bmp.ctx.fillRect(0, 0, S, S);
    rgh.ctx.fillStyle = '#e6e6e6';
    rgh.ctx.fillRect(0, 0, S, S);
    // Quilted seam lines
    col.ctx.strokeStyle = 'rgba(30, 34, 38, 0.45)';
    bmp.ctx.strokeStyle = '#383838';
    col.ctx.lineWidth = 2;
    bmp.ctx.lineWidth = 3;
    for (let i = -S; i < S * 2; i += 32) {
      col.ctx.beginPath(); col.ctx.moveTo(i, 0); col.ctx.lineTo(i + S, S); col.ctx.stroke();
      col.ctx.beginPath(); col.ctx.moveTo(i + S, 0); col.ctx.lineTo(i, S); col.ctx.stroke();
      bmp.ctx.beginPath(); bmp.ctx.moveTo(i, 0); bmp.ctx.lineTo(i + S, S); bmp.ctx.stroke();
      bmp.ctx.beginPath(); bmp.ctx.moveTo(i + S, 0); bmp.ctx.lineTo(i, S); bmp.ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const gx = hash(i * 4.1) * S;
      const gy = hash(i * 7.3) * S;
      const gr = 10 + hash(i * 2.9) * 26;
      col.ctx.fillStyle = 'rgba(34, 28, 22, 0.24)';
      col.ctx.beginPath(); col.ctx.arc(gx, gy, gr, 0, Math.PI * 2); col.ctx.fill();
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
    mattressFabric: buildMattressFabric(),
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

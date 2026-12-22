// Puzzles, items, notes, and safe code definitions for COLD CARGO (v14.0 — 3-floor Cold Fear ship)

export const SAFE_CODE = '4827';
export const FUSE_SEQUENCE = ['fuse_green', 'fuse_blue', 'fuse_red'];

export function generateSafeCode() {
  let code = '';
  for (let i = 0; i < 8; i++) {
    const n = 1000 + Math.floor(Math.random() * 9000);
    const s = String(n);
    if (!/^(\d)\1{3}$/.test(s) && s !== '1234' && s !== '4321') {
      code = s;
      break;
    }
  }
  return code || '6394';
}

export function getResolvedItemDef(id, safeCode = SAFE_CODE) {
  const base = ITEM_DEFS[id];
  if (!base) return null;
  const code = typeof safeCode === 'string' && /^\d{4}$/.test(safeCode) ? safeCode : SAFE_CODE;
  const p1 = code.slice(0, 2);
  const p2 = code.slice(2, 4);
  if (id === 'note_1') {
    return {
      ...base,
      body: [
        'DIÁRIO DO IMEDIATO — 01:40',
        '',
        'Perdemos contato com o porão após o vazamento criogênico.',
        'A senha do cofre na Cabine 02 foi dividida por segurança.',
        `Primeira metade do código: ${p1[0]} ${p1[1]} _ _`,
        '',
        'A segunda parte ficou com o técnico no Porão (Setor D).',
        '— M. Andrade',
      ].join('\n'),
      desc: `Primeiros dígitos da senha do cofre (${p1}__).`,
    };
  }
  if (id === 'note_2') {
    return {
      ...base,
      body: [
        'REGISTRO TÉCNICO — 01:55',
        '',
        'Algo se move atrás dos contêineres. Os fusíveis foram espalhados.',
        'Ordem do painel na Praça de Máquinas: Verde → Azul → Vermelho.',
        `Segunda metade do código do cofre: _ _ ${p2[0]} ${p2[1]}`,
        '',
        '— E. Silva',
      ].join('\n'),
      desc: `Últimos dígitos da senha do cofre (__${p2}).`,
    };
  }
  return base;
}

export const NON_CRITICAL_ALT_SPOTS = [
  // Level 0 — Interior, cabines, porão, máquinas, frigorífica, inundado, bombas (y = 0)
  { x: -6.5, y: 0, z: 9.0 },
  { x: -5.4, y: 0, z: 6.2 },
  { x: 5.8, y: 0, z: 8.4 },
  { x: -6.0, y: 0, z: 0.0 },
  { x: 6.0, y: 0, z: 0.2 },
  { x: -6.0, y: 0, z: -8.0 },
  { x: 6.0, y: 0, z: -8.0 },
  { x: -3.2, y: 0, z: 22.0 },
  { x: 3.1, y: 0, z: 20.5 },
  { x: -14.5, y: 0, z: -24.0 },
  { x: -18.0, y: 0, z: -21.5 },
  { x: -10.5, y: 0, z: -28.0 },
  { x: 7.5, y: 0, z: -26.5 },
  { x: 16.5, y: 0, z: -16.0 },
  { x: 17.5, y: 0, z: -27.5 },
  { x: -15.8, y: 0, z: -45.2 },
  { x: -10.2, y: 0, z: -42.0 },
  { x: -20.2, y: 0, z: -40.5 },
  { x: 5.0, y: 0, z: -48.5 },
  { x: 17.2, y: 0, z: -49.2 },
  { x: 17.5, y: 0, z: -34.2 },
  { x: -18.2, y: 0, z: -60.5 },
  { x: -9.8, y: 0, z: -61.2 },
  { x: -18.2, y: 0, z: -52.5 },
  { x: 17.5, y: 0, z: -60.5 },
  { x: 7.5, y: 0, z: -61.2 },
  { x: 17.6, y: 0, z: -54.5 },
  // Level 1 — Convés superior & Proa (y = 4.2)
  { x: 9.5, y: 4.2, z: -16.0 },
  { x: -14.0, y: 4.2, z: 4.0 },
  { x: 12.0, y: 4.2, z: 2.0 },
  { x: -9.0, y: 4.2, z: -46.0 },
  { x: 9.0, y: 4.2, z: -46.0 },
  { x: 0.0, y: 4.2, z: -42.0 },
  { x: -12.0, y: 4.2, z: -56.0 },
  { x: 11.5, y: 4.2, z: -55.0 },
];

export function randomizePickupPositions(baseSpecs, savedPositions = null) {
  const placed = [];
  const positionsMap = {};
  const specs = baseSpecs.map((s) => ({ ...s }));

  // Keep weapons and critical key items fixed so zero softlocks & QA compatibility
  for (const s of specs) {
    if (s.type === 'weapon' || s.type === 'item') {
      placed.push({ x: s.x, y: s.y || 0, z: s.z });
    }
  }

  for (const s of specs) {
    if (s.type === 'weapon' || s.type === 'item') continue;
    const saved = savedPositions && savedPositions[s.id];
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.z)) {
      s.x = Number(saved.x);
      s.y = Number.isFinite(saved.y) ? Number(saved.y) : s.y || 0;
      s.z = Number(saved.z);
      placed.push({ x: s.x, y: s.y, z: s.z });
      positionsMap[s.id] = { x: Number(s.x.toFixed(2)), y: Number(s.y.toFixed(2)), z: Number(s.z.toFixed(2)) };
      continue;
    }

    const baseY = s.y || 0;
    const candidates = NON_CRITICAL_ALT_SPOTS.filter(
      (pt) => Math.abs(pt.y - baseY) < 0.5 && Math.hypot(pt.x - s.x, pt.z - s.z) <= 24
    );
    const pool = [{ x: s.x, y: baseY, z: s.z }, ...candidates];
    let chosen = { x: s.x, y: baseY, z: s.z };
    // Try random picks that respect spacing from already-placed pickups
    for (let attempt = 0; attempt < 16; attempt++) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      let clear = true;
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        if (Math.abs(p.y - pick.y) < 0.5 && Math.hypot(p.x - pick.x, p.z - pick.z) < 1.6) {
          clear = false;
          break;
        }
      }
      if (clear) {
        chosen = pick;
        break;
      }
    }
    s.x = chosen.x;
    s.y = chosen.y;
    s.z = chosen.z;
    placed.push({ x: s.x, y: s.y, z: s.z });
    positionsMap[s.id] = { x: Number(s.x.toFixed(2)), y: Number(s.y.toFixed(2)), z: Number(s.z.toFixed(2)) };
  }

  return { specs, positionsMap };
}

export const ITEM_DEFS = {
  fuse_green: { id: 'fuse_green', name: 'Fusível Verde', color: '#38d964', desc: 'Módulo de energia verde.' },
  fuse_blue: { id: 'fuse_blue', name: 'Fusível Azul', color: '#3a86ff', desc: 'Módulo de energia azul.' },
  fuse_red: { id: 'fuse_red', name: 'Fusível Vermelho', color: '#ff4d4f', desc: 'Módulo de energia vermelho.' },
  maint_card: { id: 'maint_card', name: 'Cartão de Manutenção', color: '#4ea8de', desc: 'Destranca a Praça de Máquinas (Nível 0 — Setor C).' },
  bridge_card: { id: 'bridge_card', name: 'Cartão da Ponte', color: '#f0b429', desc: 'Destranca a Sala do Capitão (Nível 2 — Setor E).' },
  note_1: {
    id: 'note_1',
    name: 'Nota 1 — Refeitório',
    color: '#f4d35e',
    readable: true,
    body: [
      'DIÁRIO DO IMEDIATO — 01:40',
      '',
      'Perdemos contato com o porão após o vazamento criogênico.',
      'A senha do cofre na Cabine 02 foi dividida por segurança.',
      'Primeira metade do código: 4 8 _ _',
      '',
      'A segunda parte ficou com o técnico no Porão (Setor D).',
      '— M. Andrade',
    ].join('\n'),
    desc: 'Primeiros dígitos da senha do cofre (48__).',
  },
  note_2: {
    id: 'note_2',
    name: 'Nota 2 — Porão de Carga',
    color: '#f4d35e',
    readable: true,
    body: [
      'REGISTRO TÉCNICO — 01:55',
      '',
      'Algo se move atrás dos contêineres. Os fusíveis foram espalhados.',
      'Ordem do painel na Praça de Máquinas: Verde → Azul → Vermelho.',
      'Segunda metade do código do cofre: _ _ 2 7',
      '',
      '— E. Silva',
    ].join('\n'),
    desc: 'Últimos dígitos da senha do cofre (__27).',
  },
};

export function createWorldItemSpecs() {
  return [
    // Weapons (parsed by qa_check.py — keep exact field order id/type/weaponId/x/z, y after z!)
    { id: 'weapon_shotgun', type: 'weapon', weaponId: 'shotgun', x: -12.0, z: -20.0, y: 0, label: 'PEGAR SHOTGUN (PORÃO)', color: 0xe5484d },
    { id: 'weapon_smg', type: 'weapon', weaponId: 'smg', x: 9.5, z: -22.0, y: 0, label: 'PEGAR SMG (MÁQUINAS)', color: 0xf0b429 },
    { id: 'weapon_rifle', type: 'weapon', weaponId: 'rifle', x: 14.8, z: -18.2, y: 0, label: 'PEGAR METRALHADORA (MÁQUINAS)', color: 0x9aa6b0 },

    // Level 0 — Interior (y: 0)
    { id: 'medkit_infirmary', type: 'medkit', x: -6.5, z: 9.0, y: 0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'pickup_note_1', type: 'item', itemId: 'note_1', x: 4.2, z: 6.2, y: 0, label: 'NOTA 1 (48--)', color: 0xf4d35e },
    { id: 'ammo_cabin1', type: 'ammo', amount: 10, x: -6.0, z: 0.0, y: 0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'ammo_cabin3', type: 'ammo', amount: 10, x: -6.0, z: -8.0, y: 0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'medkit_cabin4', type: 'medkit', x: 6.0, z: -8.0, y: 0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'pickup_maint_card', type: 'item', itemId: 'maint_card', x: -8.5, z: -16.5, y: 0, label: 'CARTÃO MANUTENÇÃO', color: 0x4ea8de },
    { id: 'pickup_fuse_blue', type: 'item', itemId: 'fuse_blue', x: -16.6, z: -26.5, y: 0, label: 'FUSÍVEL AZUL', color: 0x3a86ff },
    { id: 'pickup_fuse_red', type: 'item', itemId: 'fuse_red', x: -7.5, z: -28.0, y: 0, label: 'FUSÍVEL VERMELHO', color: 0xff4d4f },
    { id: 'pickup_note_2', type: 'item', itemId: 'note_2', x: -17.5, z: -16.5, y: 0, label: 'NOTA 2 (--27)', color: 0xf4d35e },
    { id: 'shells_cargo', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -14.5, z: -24.0, y: 0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
    { id: 'armor_cargo', type: 'armor', amount: 50, x: -18.0, z: -21.5, y: 0, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },
    { id: 'smg_ammo_engine', type: 'ammo', ammoFor: 'smg', amount: 30, x: 7.5, z: -26.5, y: 0, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },
    { id: 'ammo_engine', type: 'ammo', amount: 10, x: 16.5, z: -16.0, y: 0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'medkit_engine', type: 'medkit', x: 17.5, z: -27.5, y: 0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'ammo_stern', type: 'ammo', amount: 10, x: -3.2, z: 22.0, y: 0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },

    // Level 0 — Câmara Frigorífica (Setor D, y: 0)
    { id: 'shells_freezer', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -15.8, z: -45.2, y: 0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
    { id: 'medkit_freezer', type: 'medkit', x: -10.2, z: -42.0, y: 0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'rifle_ammo_freezer', type: 'ammo', ammoFor: 'rifle', amount: 20, x: -20.2, z: -40.5, y: 0, label: 'MUNIÇÃO METRALHADORA (+20)', color: 0x9aa6b0 },

    // Level 0 — Casa de Máquinas (Setor C, y: 0)
    { id: 'medkit_machinery', type: 'medkit', x: 5.0, z: -48.5, y: 0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'rifle_ammo_machinery', type: 'ammo', ammoFor: 'rifle', amount: 30, x: 17.2, z: -49.2, y: 0, label: 'MUNIÇÃO METRALHADORA (+30)', color: 0x9aa6b0 },
    { id: 'armor_machinery', type: 'armor', amount: 50, x: 17.5, z: -34.2, y: 0, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },

    // Level 0 — Alojamento Inundado (Setor D, y: 0)
    { id: 'medkit_flooded', type: 'medkit', x: -18.2, z: -60.5, y: 0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'shells_flooded', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -9.8, z: -61.2, y: 0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
    { id: 'armor_flooded', type: 'armor', amount: 50, x: -18.2, z: -52.5, y: 0, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },

    // Level 0 — Sala de Bombas / Lastro (Setor C, y: 0)
    { id: 'rifle_ammo_pumps', type: 'ammo', ammoFor: 'rifle', amount: 30, x: 17.5, z: -60.5, y: 0, label: 'MUNIÇÃO METRALHADORA (+30)', color: 0x9aa6b0 },
    { id: 'smg_ammo_pumps', type: 'ammo', ammoFor: 'smg', amount: 30, x: 7.5, z: -61.2, y: 0, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },
    { id: 'medkit_pumps', type: 'medkit', x: 17.6, z: -54.5, y: 0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },

    // Level 1 — Convés Superior Externo (y: 4.2)
    { id: 'pickup_fuse_green', type: 'item', itemId: 'fuse_green', x: -8.5, z: -24.0, y: 4.2, label: 'FUSÍVEL VERDE', color: 0x38d964 },
    { id: 'armor_deck', type: 'armor', amount: 50, x: 9.5, z: -16.0, y: 4.2, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },
    { id: 'medkit_deck', type: 'medkit', x: -14.0, z: 4.0, y: 4.2, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'shells_bow', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -9.0, z: -46.0, y: 4.2, label: 'CARTUCHOS (+8)', color: 0xe5484d },
    { id: 'smg_ammo_bow', type: 'ammo', ammoFor: 'smg', amount: 30, x: 9.0, z: -46.0, y: 4.2, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },
    { id: 'medkit_bow', type: 'medkit', x: 0.0, z: -42.0, y: 4.2, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'armor_bow', type: 'armor', amount: 50, x: -12.0, z: -56.0, y: 4.2, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },

    // Level 2 — Sala do Capitão / Passadiço (y: 8.4)
    { id: 'ammo_bridge', type: 'ammo', amount: 12, x: 5.5, z: -11.0, y: 8.4, label: 'MUNIÇÃO (+12)', color: 0x6ee060 },
  ];
}

export const WORLD_OBJECT_SPECS = {
  safe: { id: 'obj_safe', x: 7.8, y: 0, z: -2.2, label: 'COFRE DA PONTE' },
  fusePanel: { id: 'obj_fuse_panel', x: 12.0, y: 0, z: -30.5, label: 'PAINEL DE FUSÍVEIS' },
  generator: { id: 'obj_generator', x: 15.5, y: 0, z: -22.0, label: 'GERADOR PRINCIPAL' },
  radio: { id: 'obj_radio', x: 0.0, y: 8.4, z: -15.5, label: 'RÁDIO DE SOCORRO (CAPITÃO)' },
  raft: { id: 'obj_raft', x: 0.0, y: 4.2, z: -50.0, label: 'EXTRAÇÃO (HELICÓPTERO NA PROA)' },
};

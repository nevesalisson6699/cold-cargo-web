// Puzzles, items, notes, and safe code definitions for COLD CARGO (v13.0 — 132x224m cryo-gas ship)

export const SAFE_CODE = '4827';
export const FUSE_SEQUENCE = ['fuse_green', 'fuse_blue', 'fuse_red'];

export const ITEM_DEFS = {
  fuse_green: { id: 'fuse_green', name: 'Fusível Verde', color: '#38d964', desc: 'Módulo de energia verde.' },
  fuse_blue: { id: 'fuse_blue', name: 'Fusível Azul', color: '#3a86ff', desc: 'Módulo de energia azul.' },
  fuse_red: { id: 'fuse_red', name: 'Fusível Vermelho', color: '#ff4d4f', desc: 'Módulo de energia vermelho.' },
  maint_card: { id: 'maint_card', name: 'Cartão de Manutenção', color: '#4ea8de', desc: 'Destranca a Praça de Máquinas (Setor C).' },
  bridge_card: { id: 'bridge_card', name: 'Cartão da Ponte', color: '#f0b429', desc: 'Destranca a Ponte de Comando (Setor E).' },
  note_1: {
    id: 'note_1',
    name: 'Nota 1 — Alojamentos',
    color: '#f4d35e',
    readable: true,
    body: [
      'DIÁRIO DO IMEDIATO — 01:40',
      '',
      'Perdemos contato com o porão após o vazamento criogênico.',
      'A senha do cofre dos alojamentos foi dividida por segurança.',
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
    // Weapons (parsed by qa_check.py)
    { id: 'weapon_shotgun', type: 'weapon', weaponId: 'shotgun', x: -38.0, z: -56.0, label: 'PEGAR SHOTGUN (PORÃO)', color: 0xe5484d },
    { id: 'weapon_smg', type: 'weapon', weaponId: 'smg', x: 38.0, z: -56.0, label: 'PEGAR SMG (MÁQUINAS)', color: 0xf0b429 },

    // Ammo per weapon type
    { id: 'shells_cargo', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -46.0, z: -64.0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
    { id: 'shells_bridge', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -12.0, z: -112.0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
    { id: 'shells_bow', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -18.0, z: -140.0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
    { id: 'smg_ammo_engine', type: 'ammo', ammoFor: 'smg', amount: 30, x: 36.0, z: -78.0, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },
    { id: 'smg_ammo_bridge', type: 'ammo', ammoFor: 'smg', amount: 30, x: 12.0, z: -112.0, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },
    { id: 'smg_ammo_bow', type: 'ammo', ammoFor: 'smg', amount: 30, x: 18.0, z: -140.0, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },

    // Key items & fuses
    { id: 'pickup_fuse_green', type: 'item', itemId: 'fuse_green', x: -34.0, z: -20.0, label: 'FUSÍVEL VERDE', color: 0x38d964 },
    { id: 'pickup_maint_card', type: 'item', itemId: 'maint_card', x: -34.0, z: -48.0, label: 'CARTÃO MANUTENÇÃO', color: 0x4ea8de },
    { id: 'pickup_fuse_blue', type: 'item', itemId: 'fuse_blue', x: -56.0, z: -88.0, label: 'FUSÍVEL AZUL', color: 0x3a86ff },
    { id: 'pickup_fuse_red', type: 'item', itemId: 'fuse_red', x: -32.0, z: -92.0, label: 'FUSÍVEL VERMELHO', color: 0xff4d4f },

    // Notes with safe code halves
    { id: 'pickup_note_1', type: 'item', itemId: 'note_1', x: 14.0, z: -48.0, label: 'NOTA 1 (48--)', color: 0xf4d35e },
    { id: 'pickup_note_2', type: 'item', itemId: 'note_2', x: -56.0, z: -56.0, label: 'NOTA 2 (--27)', color: 0xf4d35e },

    // Medkits (+40 HP)
    { id: 'medkit_deck', type: 'medkit', x: 26.0, z: 24.0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'medkit_quarters', type: 'medkit', x: 0.0, z: -64.0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'medkit_cargo', type: 'medkit', x: -42.0, z: -80.0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'medkit_engine', type: 'medkit', x: 56.0, z: -48.0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'medkit_bow', type: 'medkit', x: 0.0, z: -134.0, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },

    // Armor vests (+50 ARMOR)
    { id: 'armor_deck', type: 'armor', amount: 50, x: 28.0, z: -14.0, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },
    { id: 'armor_cargo', type: 'armor', amount: 50, x: -54.0, z: -72.0, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },
    { id: 'armor_bow', type: 'armor', amount: 50, x: -24.0, z: -150.0, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },

    // Loose pistol ammo boxes
    { id: 'ammo_deck', type: 'ammo', amount: 10, x: 14.0, z: 18.0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'ammo_corridor', type: 'ammo', amount: 10, x: -12.0, z: -48.0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'ammo_engine', type: 'ammo', amount: 10, x: 34.0, z: -90.0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'ammo_bridge', type: 'ammo', amount: 12, x: 16.0, z: -108.0, label: 'MUNIÇÃO (+12)', color: 0x6ee060 },
  ];
}

export const WORLD_OBJECT_SPECS = {
  safe: { id: 'obj_safe', x: -14.0, z: -84.0, label: 'COFRE DA PONTE' },
  fusePanel: { id: 'obj_fuse_panel', x: 40.0, z: -94.0, label: 'PAINEL DE FUSÍVEIS' },
  generator: { id: 'obj_generator', x: 48.0, z: -68.0, label: 'GERADOR PRINCIPAL' },
  radio: { id: 'obj_radio', x: 0.0, z: -112.0, label: 'RÁDIO DE SOCORRO' },
  raft: { id: 'obj_raft', x: 0.0, z: 54.0, label: 'BALSA DE EXTRAÇÃO' },
};

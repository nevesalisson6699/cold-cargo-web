// Puzzle definitions, item SVG icons, notes, keycodes, and world interactables

export const SAFE_CODE = '4827';
export const FUSE_SEQUENCE = ['fuse_blue', 'fuse_red', 'fuse_green'];

export const ITEM_DEFS = {
  maint_card: {
    id: 'maint_card',
    name: 'Cartão de Manutenção',
    desc: 'Destranca a porta Leste do Corredor Central para a Sala de Máquinas (Setor C).',
    color: '#4ea8de',
    icon: `<svg viewBox="0 0 32 32" fill="none"><rect x="4" y="7" width="24" height="18" rx="2" stroke="#4ea8de" stroke-width="2" fill="#102536"/><rect x="4" y="11" width="24" height="4" fill="#4ea8de"/><rect x="8" y="18" width="8" height="3" rx="1" fill="#8ecae6"/></svg>`,
  },
  bridge_card: {
    id: 'bridge_card',
    name: 'Cartão da Ponte',
    desc: 'Acesso à Ponte de Comando (Setor E). Requer o gerador principal ligado.',
    color: '#ff9f1c',
    icon: `<svg viewBox="0 0 32 32" fill="none"><rect x="4" y="7" width="24" height="18" rx="2" stroke="#ff9f1c" stroke-width="2" fill="#2e1d08"/><rect x="4" y="11" width="24" height="4" fill="#ff9f1c"/><circle cx="22" cy="19.5" r="2.2" fill="#ffe066"/></svg>`,
  },
  fuse_blue: {
    id: 'fuse_blue',
    name: 'Fusível Azul',
    desc: '1º fusível do painel de energia da Sala de Máquinas (Azul → Vermelho → Verde).',
    color: '#3a86ff',
    icon: `<svg viewBox="0 0 32 32" fill="none"><rect x="10" y="6" width="12" height="20" rx="2" stroke="#3a86ff" stroke-width="2" fill="#0d1e38"/><rect x="12" y="3" width="8" height="4" fill="#9fb3c8"/><rect x="12" y="25" width="8" height="4" fill="#9fb3c8"/><rect x="13" y="11" width="6" height="10" rx="1" fill="#3a86ff"/></svg>`,
  },
  fuse_red: {
    id: 'fuse_red',
    name: 'Fusível Vermelho',
    desc: '2º fusível do painel de energia da Sala de Máquinas (Azul → Vermelho → Verde).',
    color: '#ff4d4f',
    icon: `<svg viewBox="0 0 32 32" fill="none"><rect x="10" y="6" width="12" height="20" rx="2" stroke="#ff4d4f" stroke-width="2" fill="#361114"/><rect x="12" y="3" width="8" height="4" fill="#9fb3c8"/><rect x="12" y="25" width="8" height="4" fill="#9fb3c8"/><rect x="13" y="11" width="6" height="10" rx="1" fill="#ff4d4f"/></svg>`,
  },
  fuse_green: {
    id: 'fuse_green',
    name: 'Fusível Verde',
    desc: '3º fusível do painel de energia da Sala de Máquinas (Azul → Vermelho → Verde).',
    color: '#38d964',
    icon: `<svg viewBox="0 0 32 32" fill="none"><rect x="10" y="6" width="12" height="20" rx="2" stroke="#38d964" stroke-width="2" fill="#0d2e17"/><rect x="12" y="3" width="8" height="4" fill="#9fb3c8"/><rect x="12" y="25" width="8" height="4" fill="#9fb3c8"/><rect x="13" y="11" width="6" height="10" rx="1" fill="#38d964"/></svg>`,
  },
  note_1: {
    id: 'note_1',
    name: 'Nota 1 — Técnico de Carga (Porão)',
    desc: 'Helios BioMaritime — Amostra B-4: refrigeração falhou na tempestade. Código do cofre: 48__.',
    lines: [
      'Helios BioMaritime — Carga Prioritária: "Amostra B-4".',
      'A tempestade cortou a energia dos tanques criogênicos do Porão.',
      'Algo dentro dos contêineres ainda se move no escuro.',
      'Troquei a senha do Cofre da Ponte antes de sair: 48__.',
    ],
    color: '#f4d35e',
    icon: `<svg viewBox="0 0 32 32" fill="none"><rect x="6" y="4" width="20" height="24" rx="2" stroke="#f4d35e" stroke-width="2" fill="#2a2410"/><line x1="10" y1="11" x2="22" y2="11" stroke="#f4d35e" stroke-width="2"/><line x1="10" y1="16" x2="22" y2="16" stroke="#f4d35e" stroke-width="1.5"/><line x1="10" y1="21" x2="17" y2="21" stroke="#f4d35e" stroke-width="1.5"/></svg>`,
  },
  note_2: {
    id: 'note_2',
    name: 'Nota 2 — Eng. Marcos Lemos (Corredor)',
    desc: 'Retirei os 3 fusíveis (AZUL → VERMELHO → VERDE). Cartão no cofre: __27.',
    lines: [
      'Eng. Marcos Lemos — Registro de Contenção (M/V Meridian-4).',
      'Retirei os 3 fusíveis para travar o surto: AZUL → VERMELHO → VERDE.',
      'Tranquei o Cartão da Ponte no cofre do Corredor Central.',
      'Segunda metade da senha do cofre: __27.',
    ],
    color: '#f4d35e',
    icon: `<svg viewBox="0 0 32 32" fill="none"><rect x="6" y="4" width="20" height="24" rx="2" stroke="#f4d35e" stroke-width="2" fill="#2a2410"/><line x1="10" y1="11" x2="22" y2="11" stroke="#f4d35e" stroke-width="2"/><line x1="10" y1="16" x2="20" y2="16" stroke="#f4d35e" stroke-width="1.5"/><line x1="10" y1="21" x2="22" y2="21" stroke="#f4d35e" stroke-width="1.5"/></svg>`,
  },
};

// Fase 8: armas coletáveis e munição por tipo (shells = shotgun, smg = metralhadora)
const WEAPON_ITEM_SPECS = [
  { id: 'weapon_shotgun', type: 'weapon', weaponId: 'shotgun', x: -16.5, z: -21.0, label: 'PEGAR SHOTGUN (PORÃO)', color: 0xe5484d },
  { id: 'weapon_smg', type: 'weapon', weaponId: 'smg', x: 16.5, z: -23.5, label: 'PEGAR SMG (SALA DE MÁQUINAS)', color: 0xf0b429 },
  { id: 'shells_cargo', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -18.0, z: -22.0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
  { id: 'shells_bridge', type: 'ammo', ammoFor: 'shotgun', amount: 8, x: -2.4, z: -34.0, label: 'CARTUCHOS (+8)', color: 0xe5484d },
  { id: 'smg_ammo_engine', type: 'ammo', ammoFor: 'smg', amount: 30, x: 12.5, z: -22.0, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },
  { id: 'smg_ammo_bridge', type: 'ammo', ammoFor: 'smg', amount: 30, x: 2.4, z: -34.0, label: 'MUNIÇÃO SMG (+30)', color: 0xf0b429 },
];

export function createWorldItemSpecs() {
  return [...WEAPON_ITEM_SPECS, ...createBaseItemSpecs()];
}

function createBaseItemSpecs() {
  return [
    // Key items & fuses
    { id: 'pickup_fuse_green', type: 'item', itemId: 'fuse_green', x: -11.4, z: -9.5, label: 'FUSÍVEL VERDE', color: 0x38d964 },
    { id: 'pickup_maint_card', type: 'item', itemId: 'maint_card', x: -14.5, z: -16.8, label: 'CARTÃO MANUTENÇÃO', color: 0x4ea8de },
    { id: 'pickup_fuse_blue', type: 'item', itemId: 'fuse_blue', x: -20.8, z: -28.6, label: 'FUSÍVEL AZUL', color: 0x3a86ff },
    { id: 'pickup_fuse_red', type: 'item', itemId: 'fuse_red', x: -11.6, z: -29.4, label: 'FUSÍVEL VERMELHO', color: 0xff4d4f },

    // Notes with 4-digit safe code halves
    { id: 'pickup_note_1', type: 'item', itemId: 'note_1', x: 4.3, z: -16.8, label: 'NOTA 1 (48--)', color: 0xf4d35e },
    { id: 'pickup_note_2', type: 'item', itemId: 'note_2', x: -21.2, z: -18.5, label: 'NOTA 2 (--27)', color: 0xf4d35e },

    // Medkits (+40 HP, max 100)
    { id: 'medkit_deck', type: 'medkit', x: 11.8, z: 12.2, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'medkit_cargo', type: 'medkit', x: -16.2, z: -24.4, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },
    { id: 'medkit_engine', type: 'medkit', x: 19.6, z: -16.4, label: 'KIT MÉDICO (+40 HP)', color: 0xff595e },

    // Armor vests (+50 ARMOR, max 100)
    { id: 'armor_deck', type: 'armor', amount: 50, x: 11.2, z: -5.5, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },
    { id: 'armor_cargo', type: 'armor', amount: 50, x: -21.2, z: -25.0, label: 'PEGAR COLETE (+50 ARMOR)', color: 0x38bdf8 },

    // Loose ammo boxes (+10 reserve)
    { id: 'ammo_deck', type: 'ammo', amount: 10, x: 5.5, z: 4.5, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'ammo_corridor', type: 'ammo', amount: 10, x: -4.2, z: -17.0, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'ammo_engine', type: 'ammo', amount: 10, x: 11.5, z: -26.5, label: 'MUNIÇÃO (+10)', color: 0x6ee060 },
    { id: 'ammo_bridge', type: 'ammo', amount: 12, x: 5.2, z: -34.0, label: 'MUNIÇÃO (+12)', color: 0x6ee060 },
  ];
}

export const WORLD_OBJECT_SPECS = {
  safe: { id: 'obj_safe', x: -4.2, z: -26.0, label: 'COFRE DA PONTE' },
  fusePanel: { id: 'obj_fuse_panel', x: 14.8, z: -28.2, label: 'PAINEL DE FUSÍVEIS' },
  generator: { id: 'obj_generator', x: 18.2, z: -21.2, label: 'GERADOR PRINCIPAL' },
  radio: { id: 'obj_radio', x: 0.0, z: -37.2, label: 'RÁDIO DE SOCORRO' },
  raft: { id: 'obj_raft', x: 0.0, z: 15.5, label: 'BALSA DE EXTRAÇÃO' },
};

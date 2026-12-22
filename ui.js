// UI & Modal Manager: Start Menu, Pause, Remappable Controls, Audio/Graphics Settings,
// Inventory, Safe Keypad, Fuse Panel, HUD, Game Over, Mission Complete & Local Records

import { ITEM_DEFS, SAFE_CODE, FUSE_SEQUENCE, getResolvedItemDef } from './puzzles.js?v=30';

const GFX_STORAGE_KEY = 'cold_cargo_gfx_v1';
const CONTROLS_STORAGE_KEY = 'cold_cargo_controls_v1';
const RECORDS_STORAGE_KEY = 'cold_cargo_records_v1';
const DIFFICULTY_STORAGE_KEY = 'cold_cargo_difficulty_v1';
export const SAVES_STORAGE_KEY = 'cold_cargo_saves_v1';
export const SAVE_SLOT_IDS = ['autosave', 'slot1', 'slot2', 'slot3'];

const SLOT_LABELS = {
  autosave: 'AUTOSAVE',
  slot1: 'SLOT 1',
  slot2: 'SLOT 2',
  slot3: 'SLOT 3',
};

export function loadAllSaves() {
  const result = { autosave: null, slot1: null, slot2: null, slot3: null };
  try {
    const raw = localStorage.getItem(SAVES_STORAGE_KEY);
    if (!raw) return result;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return result;
    for (const id of SAVE_SLOT_IDS) {
      const entry = parsed[id];
      if (entry && typeof entry === 'object' && entry.player && Number.isFinite(entry.timestamp)) {
        result[id] = entry;
      }
    }
    return result;
  } catch {
    return result;
  }
}

export function saveSlotData(slotId, payload) {
  if (!SAVE_SLOT_IDS.includes(slotId)) return loadAllSaves();
  const all = loadAllSaves();
  all[slotId] = payload;
  try {
    localStorage.setItem(SAVES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota/access errors
  }
  return all;
}

export function deleteSlotData(slotId) {
  if (!SAVE_SLOT_IDS.includes(slotId)) return loadAllSaves();
  const all = loadAllSaves();
  all[slotId] = null;
  try {
    localStorage.setItem(SAVES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
  return all;
}

export function getLatestSaveSlot() {
  const all = loadAllSaves();
  let best = null;
  for (const id of SAVE_SLOT_IDS) {
    const entry = all[id];
    if (!entry) continue;
    if (!best || entry.timestamp > best.data.timestamp) {
      best = { slotId: id, data: entry };
    }
  }
  return best;
}

function formatSaveTimestamp(ts) {
  if (!Number.isFinite(ts)) return '--/-- --:--';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${mi}`;
}

export const DIFFICULTY_PRESETS = {
  easy: {
    hpMult: 0.75,
    dmgMult: 0.65,
    downedDuration: 8.0,
    ammoPickup: 14,
    label: 'Fácil',
  },
  normal: {
    hpMult: 1.0,
    dmgMult: 1.0,
    downedDuration: 6.0,
    ammoPickup: 10,
    label: 'Normal',
  },
  nightmare: {
    hpMult: 1.35,
    dmgMult: 1.45,
    downedDuration: 4.5,
    ammoPickup: 7,
    label: 'Pesadelo',
  },
};

export function loadDifficulty() {
  try {
    const raw = localStorage.getItem(DIFFICULTY_STORAGE_KEY);
    if (raw && Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, raw)) {
      return raw;
    }
    return 'normal';
  } catch {
    return 'normal';
  }
}

export function saveDifficulty(diffKey) {
  try {
    if (Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, diffKey)) {
      localStorage.setItem(DIFFICULTY_STORAGE_KEY, diffKey);
    }
  } catch {
    // Ignore storage errors
  }
}

export const DEFAULT_CONTROLS = {
  keybinds: {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    sprint: 'ShiftLeft',
    interact: 'KeyE',
    reload: 'KeyR',
    flashlight: 'KeyF',
    inventory: 'KeyI',
    map: 'KeyM',
    pause: 'KeyP',
  },
  sensitivity: 1.0,
  invertX: false,
  invertY: false,
};

export const ACTION_ORDER = [
  'forward',
  'backward',
  'left',
  'right',
  'sprint',
  'interact',
  'reload',
  'flashlight',
  'inventory',
  'map',
  'pause',
];

export const ACTION_LABELS = {
  forward: 'Mover para frente',
  backward: 'Mover para trás',
  left: 'Mover para esquerda',
  right: 'Mover para direita',
  sprint: 'Correr',
  interact: 'Interagir',
  reload: 'Recarregar',
  flashlight: 'Lanterna',
  inventory: 'Inventário',
  map: 'Mapa completo',
  pause: 'Pausar',
};

export function formatKeyCode(code) {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num${code.slice(6)}`;
  const map = {
    ShiftLeft: 'Shift',
    ShiftRight: 'RShift',
    ControlLeft: 'Ctrl',
    ControlRight: 'RCtrl',
    AltLeft: 'Alt',
    AltRight: 'RAlt',
    Space: 'Space',
    Tab: 'Tab',
    Enter: 'Enter',
    Escape: 'Esc',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Backspace: 'Bksp',
  };
  return map[code] || code;
}

export function cloneDefaultControls() {
  return {
    keybinds: { ...DEFAULT_CONTROLS.keybinds },
    sensitivity: DEFAULT_CONTROLS.sensitivity,
    invertX: DEFAULT_CONTROLS.invertX,
    invertY: DEFAULT_CONTROLS.invertY,
  };
}

export function loadGraphicsSettings() {
  try {
    const raw = localStorage.getItem(GFX_STORAGE_KEY);
    if (!raw) return { quality: 'medium', shipBob: true, brightness: 1.12, hudHidden: false };
    const parsed = JSON.parse(raw);
    const quality = ['low', 'medium', 'high'].includes(parsed.quality) ? parsed.quality : 'medium';
    const shipBob = typeof parsed.shipBob === 'boolean' ? parsed.shipBob : true;
    const hudHidden = Boolean(parsed.hudHidden);
    const brightness =
      typeof parsed.brightness === 'number' && Number.isFinite(parsed.brightness)
        ? Math.min(1.6, Math.max(0.7, Math.round(parsed.brightness * 20) / 20))
        : 1.12;
    return { quality, shipBob, brightness, hudHidden };
  } catch {
    return { quality: 'medium', shipBob: true, brightness: 1.12, hudHidden: false };
  }
}

export function saveGraphicsSettings(settings) {
  try {
    const brightness =
      typeof settings.brightness === 'number' && Number.isFinite(settings.brightness)
        ? Math.min(1.6, Math.max(0.7, Number(settings.brightness.toFixed(2))))
        : 1.12;
    localStorage.setItem(GFX_STORAGE_KEY, JSON.stringify({
      quality: settings.quality,
      shipBob: Boolean(settings.shipBob),
      brightness,
      hudHidden: Boolean(settings.hudHidden),
    }));
  } catch {
    // Ignore storage errors
  }
}

export function loadControlSettings() {
  const base = cloneDefaultControls();
  try {
    const raw = localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      if (parsed.keybinds && typeof parsed.keybinds === 'object') {
        for (const action of ACTION_ORDER) {
          if (typeof parsed.keybinds[action] === 'string' && parsed.keybinds[action].length > 0) {
            base.keybinds[action] = parsed.keybinds[action];
          }
        }
      }
      if (typeof parsed.sensitivity === 'number' && Number.isFinite(parsed.sensitivity)) {
        base.sensitivity = Math.min(2.5, Math.max(0.2, Math.round(parsed.sensitivity * 10) / 10));
      }
      if (typeof parsed.invertX === 'boolean') base.invertX = parsed.invertX;
      if (typeof parsed.invertY === 'boolean') base.invertY = parsed.invertY;
    }
    return base;
  } catch {
    return base;
  }
}

export function saveControlSettings(controls) {
  try {
    localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify({
      keybinds: { ...controls.keybinds },
      sensitivity: Number(controls.sensitivity.toFixed(1)),
      invertX: Boolean(controls.invertX),
      invertY: Boolean(controls.invertY),
    }));
  } catch {
    // Ignore storage errors
  }
}

export function loadRecords() {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return { bestTimeSec: null, bestHeadshots: 0 };
    const parsed = JSON.parse(raw);
    return {
      bestTimeSec:
        typeof parsed.bestTimeSec === 'number' && Number.isFinite(parsed.bestTimeSec) && parsed.bestTimeSec > 0
          ? parsed.bestTimeSec
          : null,
      bestHeadshots:
        typeof parsed.bestHeadshots === 'number' && Number.isFinite(parsed.bestHeadshots) && parsed.bestHeadshots >= 0
          ? Math.floor(parsed.bestHeadshots)
          : 0,
    };
  } catch {
    return { bestTimeSec: null, bestHeadshots: 0 };
  }
}

export function saveRecords(records) {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify({
      bestTimeSec: records.bestTimeSec,
      bestHeadshots: records.bestHeadshots,
    }));
  } catch {
    // Ignore storage errors
  }
}

export function resetRecords() {
  const empty = { bestTimeSec: null, bestHeadshots: 0 };
  try {
    localStorage.removeItem(RECORDS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return empty;
}

export function updateRecords(timeSec, headshots) {
  const rec = loadRecords();
  const roundedTime = Number(Math.max(0.1, timeSec).toFixed(1));
  const newBestTime = rec.bestTimeSec === null || roundedTime < rec.bestTimeSec;
  const newBestHeadshots = headshots > rec.bestHeadshots;
  if (newBestTime) rec.bestTimeSec = roundedTime;
  if (newBestHeadshots) rec.bestHeadshots = Math.floor(headshots);
  saveRecords(rec);
  return { records: rec, newBestTime, newBestHeadshots };
}

function formatTime(sec) {
  if (sec === null || !Number.isFinite(sec)) return '--:--';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

export function createUI({
  controls,
  difficulty = 'normal',
  qaMode = false,
  onStart,
  onContinue,
  onSaveToSlot,
  onLoadFromSlot,
  onDeleteSlot,
  onOpenExtras,
  onCloseExtras,
  onExtrasStep,
  onDismissUpdate,
  onResume,
  onRestart,
  onReturnToMenu,
  onAudioChange,
  onMenuHover,
  onMenuClick,
  onGraphicsChange,
  onControlsChange,
  onDifficultyChange,
  onResetRecords,
  onSkipIntro,
  onOpenTutorial,
  onCloseTutorial,
  onSafeUnlocked,
  onWrongCode,
  onFuseStep,
  onFuseComplete,
}) {
  const elHud = document.getElementById('hud');
  const elStartMenu = document.getElementById('start-menu');
  const elStartRecord = document.getElementById('start-record');
  const elBtnContinue = document.getElementById('btn-continue');
  const elContinueMeta = document.getElementById('continue-meta');
  const elNewGameConfirm = document.getElementById('new-game-confirm');
  const elBossHud = document.getElementById('boss-hud');
  const elBossHpFill = document.getElementById('boss-hp-fill');
  const elPauseMenu = document.getElementById('pause-menu');
  const elOptionsNavTabs = document.getElementById('options-nav-tabs');
  const elOptTabBtns = Array.from(document.querySelectorAll('#options-nav-tabs .opt-tab-btn'));
  const elPauseMain = document.getElementById('pause-main');
  const elPauseControls = document.getElementById('pause-controls');
  const elPauseAudio = document.getElementById('pause-audio');
  const elPauseGraphics = document.getElementById('pause-graphics');

  const elSaveLoadModal = document.getElementById('save-load-modal');
  const elSaveLoadTitle = document.getElementById('save-load-title');
  const elSaveLoadNotice = document.getElementById('save-load-notice');
  const elSaveSlotsList = document.getElementById('save-slots-list');

  const elExtrasOverlay = document.getElementById('extras-overlay');
  const elExtrasStage = document.getElementById('extras-stage');
  const elExtrasCategory = document.getElementById('extras-category');
  const elExtrasName = document.getElementById('extras-name');
  const elExtrasDesc = document.getElementById('extras-desc');
  const elExtrasCounter = document.getElementById('extras-counter');

  const elCreditsOverlay = document.getElementById('credits-overlay');
  const elUpdateToast = document.getElementById('update-toast');
  const elUpdateToastText = document.getElementById('update-toast-text');
  const elBtnUpdateReload = document.getElementById('btn-update-reload');
  const elBtnUpdateDismiss = document.getElementById('btn-update-dismiss');
  const elGamepadToast = document.getElementById('gamepad-toast');
  const elGamepadStatus = document.getElementById('gamepad-status');
  let gamepadToastTimer = null;
  let lastGpFocusedBtn = null;

  function showGamepadToast(message, disconnected = false) {
    if (!elGamepadToast) return;
    elGamepadToast.textContent = message;
    elGamepadToast.classList.toggle('disconnected', Boolean(disconnected));
    elGamepadToast.classList.remove('hidden');
    if (gamepadToastTimer) clearTimeout(gamepadToastTimer);
    gamepadToastTimer = setTimeout(() => {
      elGamepadToast.classList.add('hidden');
      gamepadToastTimer = null;
    }, 3200);
  }

  function updateGamepadStatus(info) {
    if (!elGamepadStatus) return;
    if (info && info.connected) {
      const modeLabel = info.mapping === 'standard' ? 'Standard' : 'Genérico USB';
      elGamepadStatus.textContent = `Conectado: ${info.id} (${modeLabel})`;
      elGamepadStatus.classList.add('connected');
    } else {
      elGamepadStatus.textContent = 'Nenhum controle conectado';
      elGamepadStatus.classList.remove('connected');
    }
  }

  function clearGamepadFocus() {
    if (lastGpFocusedBtn) {
      lastGpFocusedBtn.classList.remove('gp-focus');
      lastGpFocusedBtn = null;
    }
  }

  function getActiveMenuContainer() {
    const elNewGameConfirm = document.getElementById('new-game-confirm');
    const candidates = [
      elNewGameConfirm,
      elSaveLoadModal,
      elCreditsOverlay,
      elExtrasOverlay,
      elNoteReaderModal,
      elKeypadModal,
      elFuseModal,
      elInventoryModal,
      elMapModal,
      elTutorialModal,
      elPauseMenu,
      elGameOver,
      elMissionComplete,
      elStartMenu,
    ];
    for (const el of candidates) {
      if (el && !el.classList.contains('hidden')) return el;
    }
    return null;
  }

  function handleGamepadMenuNav(navDir, confirmPressed, backPressed) {
    const active = getActiveMenuContainer();
    if (!active) {
      clearGamepadFocus();
      return false;
    }

    if (backPressed) {
      const backSelectors = [
        '#btn-cancel-new-game',
        '#btn-close-save-load',
        '#btn-credits-back',
        '#btn-extras-back',
        '#btn-close-note-reader',
        '#btn-close-keypad',
        '#btn-close-fuse',
        '#btn-close-inventory',
        '#btn-close-map',
        '[data-pause-back]',
        '#btn-resume',
      ];
      for (const sel of backSelectors) {
        const btn = active.querySelector(sel);
        if (btn && !btn.disabled && btn.offsetParent !== null) {
          clearGamepadFocus();
          btn.click();
          return true;
        }
      }
      return false;
    }

    const buttons = Array.from(active.querySelectorAll('button:not(:disabled)')).filter(
      (b) => b.offsetParent !== null
    );
    if (buttons.length === 0) return false;

    let idx = lastGpFocusedBtn ? buttons.indexOf(lastGpFocusedBtn) : -1;
    if (navDir) {
      if (idx < 0) {
        idx = 0;
      } else if (navDir === 'down' || navDir === 'right') {
        idx = (idx + 1) % buttons.length;
      } else if (navDir === 'up' || navDir === 'left') {
        idx = (idx - 1 + buttons.length) % buttons.length;
      }
      clearGamepadFocus();
      lastGpFocusedBtn = buttons[idx];
      lastGpFocusedBtn.classList.add('gp-focus');
      try {
        lastGpFocusedBtn.focus({ preventScroll: false });
      } catch {
        // Ignore focus errors in headless/hidden contexts
      }
      return true;
    }

    if (confirmPressed) {
      const target = idx >= 0 ? buttons[idx] : buttons[0];
      if (target) {
        clearGamepadFocus();
        target.click();
        return true;
      }
    }
    return false;
  }

  function showUpdateToast(remoteVersion) {
    if (!elUpdateToast) return;
    if (elUpdateToastText) {
      elUpdateToastText.textContent = `Nova versão disponível (v${remoteVersion})`;
    }
    elUpdateToast.classList.remove('hidden');
  }

  function hideUpdateToast() {
    elUpdateToast?.classList.add('hidden');
  }

  function isUpdateToastVisible() {
    return elUpdateToast ? !elUpdateToast.classList.contains('hidden') : false;
  }

  elBtnUpdateReload?.addEventListener('click', () => {
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('_upd', String(Date.now()));
      window.location.replace(u.toString());
    } catch {
      window.location.reload();
    }
  });
  elBtnUpdateDismiss?.addEventListener('click', () => {
    hideUpdateToast();
    onDismissUpdate?.();
  });

  const elInventoryModal = document.getElementById('inventory-modal');
  const elInventoryGrid = document.getElementById('inventory-grid');
  const elInventoryEmpty = document.getElementById('inventory-empty');

  const elMapModal = document.getElementById('map-modal');
  const elFullMapObjective = document.getElementById('full-map-objective');
  const elFullMap = document.getElementById('full-map');
  const elMapFloorBtns = Array.from(document.querySelectorAll('#map-floor-tabs .map-floor-btn'));
  let mapViewFloor = 0;
  let mapPlayerFloor = 0;

  function syncMapFloorTabs(actualFloor = mapPlayerFloor) {
    mapPlayerFloor = actualFloor;
    for (const btn of elMapFloorBtns) {
      const fl = Number(btn.dataset.floor);
      btn.classList.toggle('active', fl === mapViewFloor);
      btn.classList.toggle('current', fl === mapPlayerFloor);
    }
  }

  for (const btn of elMapFloorBtns) {
    btn.addEventListener('click', () => {
      mapViewFloor = Number(btn.dataset.floor);
      syncMapFloorTabs(mapPlayerFloor);
    });
  }

  function getMapViewFloor() {
    return mapViewFloor;
  }

  function setMapViewFloor(floor) {
    mapViewFloor = Math.max(0, Math.min(2, Number(floor) || 0));
    syncMapFloorTabs(mapPlayerFloor);
  }

  const elNoteReaderModal = document.getElementById('note-reader-modal');
  const elNoteReaderTitle = document.getElementById('note-reader-title');
  const elNoteReaderBody = document.getElementById('note-reader-body');

  const elIntroOverlay = document.getElementById('intro-overlay');
  const elIntroFade = document.getElementById('intro-fade');
  const elIntroCaption = document.getElementById('intro-caption');
  const elSkipIntroBtn = document.getElementById('btn-skip-intro');
  const elStorySubtitle = document.getElementById('story-subtitle');

  const elKeypadModal = document.getElementById('keypad-modal');
  const elKeypadDisplay = document.getElementById('keypad-display');
  const elKeypadStatus = document.getElementById('keypad-status');

  const elFuseModal = document.getElementById('fuse-modal');
  const elFuseStatus = document.getElementById('fuse-status');
  const elFuseButtons = document.getElementById('fuse-buttons');

  const elGameOver = document.getElementById('game-over');
  const elMissionComplete = document.getElementById('mission-complete');
  const elMissionStats = document.getElementById('mission-stats');

  // HUD
  const elSectorName = document.getElementById('sector-name');
  const elObjectiveText = document.getElementById('objective-text');
  const elHudProgressSector = document.getElementById('hud-progress-sector');
  const elHudProgressBadge = document.getElementById('hud-progress-badge');
  const elHudProgressGoal = document.getElementById('hud-progress-goal');
  const elTutorialModal = document.getElementById('tutorial-modal');
  const elBtnTutorialContinue = document.getElementById('btn-tutorial-continue');
  const elBtnTabTutorial = document.getElementById('btn-tab-tutorial');
  const elStateBadge = document.getElementById('state-badge');
  const elFlashlightBadge = document.getElementById('flashlight-badge');
  const elHPValue = document.getElementById('hp-value');
  const elHPFill = document.getElementById('hp-bar-fill');
  const elArmorValue = document.getElementById('armor-value');
  const elArmorFill = document.getElementById('armor-bar-fill');
  const elStaminaValue = document.getElementById('stamina-value');
  const elStaminaFill = document.getElementById('stamina-bar-fill');
  const elAmmoCurrent = document.getElementById('ammo-current');
  const elAmmoReserve = document.getElementById('ammo-reserve');
const elAmmoSep = document.querySelector('#ammo-panel .ammo-sep');
const elWeaponName = document.getElementById('weapon-name');
const elWeaponSlots = document.getElementById('weapon-slots');
  const elCrosshair = document.getElementById('crosshair');
  const elHitmarker = document.getElementById('hitmarker');
  const elReloadBar = document.getElementById('reload-bar');
  const elReloadFill = document.getElementById('reload-fill');
  const elHitFeedback = document.getElementById('hit-feedback');
  const elInteractPrompt = document.getElementById('interact-prompt');
  const elLockHint = document.getElementById('lock-hint');
  const elDamageVignette = document.getElementById('damage-vignette');
  const elColdVignette = document.getElementById('cold-vignette');
  const elRadar = document.getElementById('radar');
  const elMinimap = document.getElementById('minimap');

  // Audio controls
  const elAudioMaster = document.getElementById('audio-master');
  const elAudioMasterVal = document.getElementById('audio-master-val');
  const elAudioSfx = document.getElementById('audio-sfx');
  const elAudioSfxVal = document.getElementById('audio-sfx-val');
  const elAudioMusic = document.getElementById('audio-music');
  const elAudioMusicVal = document.getElementById('audio-music-val');
  const elAudioAmbient = document.getElementById('audio-ambient');
  const elAudioAmbientVal = document.getElementById('audio-ambient-val');
  const elAudioMuted = document.getElementById('audio-muted');

  // Graphics controls
  const elGfxQuality = document.getElementById('gfx-quality');
  const elGfxShipBob = document.getElementById('gfx-ship-bob');
  const elBtnToggleHudPause = document.getElementById('btn-toggle-hud-pause');
  const elBtnToggleHudGfx = document.getElementById('btn-toggle-hud-gfx');
  let currentHudHidden = false;
  let currentSafeCode = SAFE_CODE;
  function setRunSafeCode(code) {
    if (typeof code === 'string' && /^\d{4}$/.test(code)) currentSafeCode = code;
  }
  let lastDamageVignette = -1;
  let lastColdVignette = -1;
  let lastPromptText = null;
  let lastPromptCls = null;
  const hudCache = {};

  function syncHudToggleLabels() {
    const label = currentHudHidden ? 'HUD: OCULTA' : 'HUD: VISÍVEL';
    if (elBtnToggleHudPause) elBtnToggleHudPause.textContent = label;
    if (elBtnToggleHudGfx) elBtnToggleHudGfx.textContent = label;
  }
  const elGfxBrightness = document.getElementById('gfx-brightness');
  const elGfxBrightnessVal = document.getElementById('gfx-brightness-val');

  // Controls panel elements
  const elRebindList = document.getElementById('rebind-list');
  const elControlsNotice = document.getElementById('controls-notice');
  const elMouseSensitivity = document.getElementById('mouse-sensitivity');
  const elMouseSensVal = document.getElementById('mouse-sens-val');
  const elMouseInvertX = document.getElementById('mouse-invert-x');
  const elMouseInvertY = document.getElementById('mouse-invert-y');
  const elResetControls = document.getElementById('btn-reset-controls');

  // Hint kbd elements
  const hintEls = {
    move: document.querySelector('[data-bind-hint="move"]'),
    sprint: document.querySelector('[data-bind-hint="sprint"]'),
    reload: document.querySelector('[data-bind-hint="reload"]'),
    interact: document.querySelector('[data-bind-hint="interact"]'),
    flashlight: document.querySelector('[data-bind-hint="flashlight"]'),
    inventory: document.querySelector('[data-bind-hint="inventory"]'),
    map: document.querySelector('[data-bind-hint="map"]'),
    pause: document.querySelector('[data-bind-hint="pause"]'),
  };

  let pauseOpenedFromStart = false;
  let saveLoadMode = 'load';
  let saveLoadFromStart = false;
  let listeningAction = null;
  let noticeTimeout = null;
  let hitmarkerTimeout = null;
  let feedbackTimeout = null;
  let subtitleTimeout = null;

  let keypadInput = '';
  let fuseStep = 0;

  // -------------------------------------------------------------------------
  // Controls & Keybind Rebinding
  // -------------------------------------------------------------------------
  function showControlsNotice(msg) {
    if (!elControlsNotice) return;
    elControlsNotice.textContent = msg;
    if (noticeTimeout) clearTimeout(noticeTimeout);
    if (msg) {
      noticeTimeout = setTimeout(() => {
        if (elControlsNotice.textContent === msg) elControlsNotice.textContent = '';
      }, 3200);
    }
  }

  function updateControlsHints() {
    const kb = controls.keybinds;
    if (hintEls.move) {
      hintEls.move.textContent =
        formatKeyCode(kb.forward) +
        formatKeyCode(kb.left) +
        formatKeyCode(kb.backward) +
        formatKeyCode(kb.right);
    }
    if (hintEls.sprint) hintEls.sprint.textContent = formatKeyCode(kb.sprint);
    if (hintEls.reload) hintEls.reload.textContent = formatKeyCode(kb.reload);
    if (hintEls.interact) hintEls.interact.textContent = formatKeyCode(kb.interact);
    if (hintEls.flashlight) hintEls.flashlight.textContent = formatKeyCode(kb.flashlight);
    if (hintEls.inventory) hintEls.inventory.textContent = formatKeyCode(kb.inventory);
    if (hintEls.map) hintEls.map.textContent = formatKeyCode(kb.map);
    if (hintEls.pause) hintEls.pause.textContent = formatKeyCode(kb.pause);
  }

  function renderRebindList() {
    if (!elRebindList) return;
    elRebindList.innerHTML = '';
    for (const action of ACTION_ORDER) {
      const row = document.createElement('div');
      row.className = 'rebind-row';

      const label = document.createElement('span');
      label.textContent = ACTION_LABELS[action];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rebind-btn' + (listeningAction === action ? ' listening' : '');
      btn.dataset.action = action;
      btn.textContent =
        listeningAction === action
          ? 'Pressione uma tecla...'
          : formatKeyCode(controls.keybinds[action]);

      btn.addEventListener('click', () => {
        if (listeningAction === action) {
          listeningAction = null;
          showControlsNotice('');
        } else {
          listeningAction = action;
          showControlsNotice('Pressione uma tecla (Esc para cancelar)');
        }
        renderRebindList();
      });

      row.appendChild(label);
      row.appendChild(btn);
      elRebindList.appendChild(row);
    }
  }

  function syncControlsUI() {
    if (elMouseSensitivity) elMouseSensitivity.value = String(controls.sensitivity);
    if (elMouseSensVal) elMouseSensVal.textContent = `${Number(controls.sensitivity).toFixed(1)}x`;
    if (elMouseInvertX) elMouseInvertX.checked = Boolean(controls.invertX);
    if (elMouseInvertY) elMouseInvertY.checked = Boolean(controls.invertY);
    renderRebindList();
    updateControlsHints();
  }

  function cancelListening() {
    if (!listeningAction) return false;
    listeningAction = null;
    showControlsNotice('Alteração cancelada.');
    renderRebindList();
    return true;
  }

  function handleRebindKey(code) {
    if (!listeningAction) return false;
    if (code === 'Escape') {
      cancelListening();
      return true;
    }

    const targetAction = listeningAction;
    const prevKey = controls.keybinds[targetAction];
    let swappedWith = null;

    for (const action of ACTION_ORDER) {
      if (action !== targetAction && controls.keybinds[action] === code) {
        swappedWith = action;
        controls.keybinds[action] = prevKey;
        break;
      }
    }

    controls.keybinds[targetAction] = code;
    listeningAction = null;

    if (swappedWith) {
      showControlsNotice(`Tecla trocada com ${ACTION_LABELS[swappedWith]}`);
    } else {
      showControlsNotice(`${ACTION_LABELS[targetAction]} → ${formatKeyCode(code)}`);
    }

    onControlsChange?.(controls);
    syncControlsUI();
    return true;
  }

  function isListeningForKey() {
    return Boolean(listeningAction);
  }

  // -------------------------------------------------------------------------
  // Pause Tabs & Visibility
  // -------------------------------------------------------------------------
  function showPauseTab(tab) {
    if (tab !== 'controls' && listeningAction) {
      listeningAction = null;
      showControlsNotice('');
    }
    elPauseMain.classList.toggle('hidden', tab !== 'main');
    elPauseControls.classList.toggle('hidden', tab !== 'controls');
    elPauseAudio.classList.toggle('hidden', tab !== 'audio');
    elPauseGraphics.classList.toggle('hidden', tab !== 'graphics');
    for (const btn of elOptTabBtns) {
      btn.classList.toggle('active', btn.dataset.optTab === tab);
    }
    if (tab === 'controls') syncControlsUI();
  }

  function refreshContinueButton() {
    if (!elBtnContinue) return;
    const latest = getLatestSaveSlot();
    if (latest) {
      elBtnContinue.disabled = false;
      const sec = latest.data.sector ? `Setor ${latest.data.sector}` : 'Setor ?';
      const fl = Number.isFinite(latest.data.floor) ? `Nível ${latest.data.floor}` : 'Nível 0';
      if (elContinueMeta) {
        elContinueMeta.textContent = `${SLOT_LABELS[latest.slotId]} • ${sec} (${fl}) • ${formatSaveTimestamp(latest.data.timestamp)}`;
      }
    } else {
      elBtnContinue.disabled = true;
      if (elContinueMeta) elContinueMeta.textContent = 'Sem progresso salvo';
    }
  }
  refreshContinueButton();

  function showSaveLoadNotice(msg) {
    if (!elSaveLoadNotice) return;
    elSaveLoadNotice.textContent = msg || '';
  }

  function renderSaveSlots() {
    if (!elSaveSlotsList) return;
    elSaveSlotsList.innerHTML = '';
    const all = loadAllSaves();
    for (const slotId of SAVE_SLOT_IDS) {
      const data = all[slotId];
      const isAuto = slotId === 'autosave';
      const card = document.createElement('div');
      card.className = 'save-slot-card' + (isAuto ? ' autosave' : '') + (data ? ' filled' : '');

      const info = document.createElement('div');
      info.className = 'save-slot-info';
      const title = document.createElement('div');
      title.className = 'save-slot-title';
      title.textContent = SLOT_LABELS[slotId] + (isAuto ? ' (Automático)' : '');
      const meta = document.createElement('div');
      meta.className = 'save-slot-meta';
      if (data) {
        const hp = Math.max(0, Math.round(data.player?.hp ?? 0));
        const sec = data.sector ? `Setor ${data.sector}` : 'Setor ?';
        const fl = Number.isFinite(data.floor) ? `Nível ${data.floor}` : 'Nível 0';
        const t = formatTime(data.stats?.timeSec ?? 0);
        meta.textContent = `${sec} • ${fl} • HP ${hp} • ${t} • ${formatSaveTimestamp(data.timestamp)}`;
      } else {
        meta.textContent = isAuto ? 'Nenhum autosave registrado' : 'Slot vazio';
      }
      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'save-slot-actions';
      if (saveLoadMode === 'save') {
        if (!isAuto) {
          const btnSave = document.createElement('button');
          btnSave.type = 'button';
          btnSave.className = 'btn-primary';
          btnSave.textContent = data ? 'SOBRESCREVER' : 'SALVAR';
          btnSave.addEventListener('click', () => {
            onSaveToSlot?.(slotId);
            showSaveLoadNotice(`Jogo salvo em ${SLOT_LABELS[slotId]}.`);
            renderSaveSlots();
            refreshContinueButton();
          });
          actions.appendChild(btnSave);
        }
      } else if (data) {
        const btnLoad = document.createElement('button');
        btnLoad.type = 'button';
        btnLoad.className = 'btn-primary';
        btnLoad.textContent = 'CARREGAR';
        btnLoad.addEventListener('click', () => {
          closeSaveLoadModal(false);
          onLoadFromSlot?.(slotId);
        });
        actions.appendChild(btnLoad);
      }

      if (data) {
        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'btn-danger';
        btnDel.textContent = 'APAGAR';
        btnDel.addEventListener('click', () => {
          onDeleteSlot?.(slotId);
          showSaveLoadNotice(`${SLOT_LABELS[slotId]} apagado.`);
          renderSaveSlots();
          refreshContinueButton();
        });
        actions.appendChild(btnDel);
      }

      card.appendChild(info);
      card.appendChild(actions);
      elSaveSlotsList.appendChild(card);
    }
  }

  function openSaveLoadModal(mode = 'load', fromStart = false) {
    if (!elSaveLoadModal) return;
    saveLoadMode = mode === 'save' ? 'save' : 'load';
    saveLoadFromStart = Boolean(fromStart);
    if (elSaveLoadTitle) {
      elSaveLoadTitle.textContent = saveLoadMode === 'save' ? 'SALVAR JOGO' : 'CARREGAR JOGO';
    }
    showSaveLoadNotice('');
    renderSaveSlots();
    if (saveLoadFromStart) {
      elStartMenu.classList.add('hidden');
    } else {
      elPauseMenu.classList.add('hidden');
    }
    elSaveLoadModal.classList.remove('hidden');
  }

  function closeSaveLoadModal(restoreParent = true) {
    if (!elSaveLoadModal) return;
    elSaveLoadModal.classList.add('hidden');
    if (restoreParent) {
      if (saveLoadFromStart) {
        elStartMenu.classList.remove('hidden');
        refreshContinueButton();
      } else {
        elPauseMenu.classList.remove('hidden');
        showPauseTab('main');
      }
    }
  }

  function showExtras(visible) {
    elExtrasOverlay?.classList.toggle('hidden', !visible);
  }

  function updateExtrasInfo({ name, category, desc, index, total }) {
    if (elExtrasName) elExtrasName.textContent = name || '';
    if (elExtrasCategory) elExtrasCategory.textContent = category || '';
    if (elExtrasDesc) elExtrasDesc.textContent = desc || '';
    if (elExtrasCounter) elExtrasCounter.textContent = `${index} / ${total}`;
  }

  function showCredits(visible) {
    elCreditsOverlay?.classList.toggle('hidden', !visible);
    if (visible) {
      elStartMenu.classList.add('hidden');
    } else {
      elStartMenu.classList.remove('hidden');
      refreshContinueButton();
    }
  }

  function updateStartRecord(rec) {
    if (!elStartRecord) return;
    const r = rec || loadRecords();
    if (r && r.bestTimeSec !== null) {
      elStartRecord.textContent = `RECORDE: ${formatTime(r.bestTimeSec)}`;
      elStartRecord.classList.remove('hidden');
    } else {
      elStartRecord.textContent = '';
      elStartRecord.classList.add('hidden');
    }
  }
  updateStartRecord(loadRecords());

  function updateBossHUD(bossSnap) {
    if (!elBossHud || !elBossHpFill) return;
    if (!bossSnap || bossSnap.state === 'MORTO' || bossSnap.hp <= 0) {
      elBossHud.classList.add('hidden');
      return;
    }
    elBossHud.classList.remove('hidden');
    const pct = Math.max(0, Math.min(100, (bossSnap.hp / Math.max(1, bossSnap.maxHP)) * 100));
    elBossHpFill.style.width = `${pct.toFixed(1)}%`;
  }

  function showStartMenu(visible) {
    elStartMenu.classList.toggle('hidden', !visible);
    elNewGameConfirm?.classList.add('hidden');
    if (visible) {
      elHud.classList.add('hidden');
      elExtrasOverlay?.classList.add('hidden');
      elCreditsOverlay?.classList.add('hidden');
      elSaveLoadModal?.classList.add('hidden');
      updateStartRecord();
      refreshContinueButton();
    }
  }

  function showPauseMenu(visible, tab = 'main', fromStart = false) {
    if (visible) {
      pauseOpenedFromStart = Boolean(fromStart);
      elOptionsNavTabs?.classList.toggle('hidden', !pauseOpenedFromStart);
      elPauseMenu.classList.remove('hidden');
      showPauseTab(tab);
    } else {
      listeningAction = null;
      showControlsNotice('');
      elOptionsNavTabs?.classList.add('hidden');
      elPauseMenu.classList.add('hidden');
      if (pauseOpenedFromStart) {
        pauseOpenedFromStart = false;
        elStartMenu.classList.remove('hidden');
        refreshContinueButton();
      }
    }
  }

  function showGameOver(visible) {
    elGameOver.classList.toggle('hidden', !visible);
    if (visible) showStorySubtitle('');
  }

  function showMissionComplete(visible, stats, recordInfo) {
    elMissionComplete.classList.toggle('hidden', !visible);
    if (visible) showStorySubtitle('');
    if (!visible || !stats) return;
    const acc = stats.shots > 0 ? Math.round((stats.hits / stats.shots) * 100) : 0;
    const rec = recordInfo?.records || loadRecords();
    const timeTag = recordInfo?.newBestTime ? ' <span class="stat-record">(NOVO RECORDE!)</span>' : '';
    const hsTag = recordInfo?.newBestHeadshots ? ' <span class="stat-record">(NOVO RECORDE!)</span>' : '';
    const diffLabel = stats.difficultyLabel || DIFFICULTY_PRESETS[difficulty]?.label || 'Normal';
    elMissionStats.innerHTML = `
      <div class="stat-row"><span>Dificuldade</span><strong>${diffLabel}</strong></div>
      <div class="stat-row"><span>Tempo Total</span><strong>${formatTime(stats.timeSec)}${timeTag}</strong></div>
      <div class="stat-row"><span>Melhor Tempo</span><strong class="stat-record">${formatTime(rec.bestTimeSec)}</strong></div>
      <div class="stat-row"><span>Setores Visitados</span><strong>${stats.sectorsVisited} / 5</strong></div>
      <div class="stat-row"><span>Itens Coletados</span><strong>${stats.itemsFound}</strong></div>
      <div class="stat-row"><span>Inimigos Finalizados</span><strong>${stats.kills}</strong></div>
      <div class="stat-row"><span>Tiros Disparados</span><strong>${stats.shots}</strong></div>
      <div class="stat-row"><span>Precisão</span><strong>${acc}%</strong></div>
      <div class="stat-row"><span>Headshots</span><strong>${stats.headshots}${hsTag}</strong></div>
      <div class="stat-row"><span>Recorde Headshots</span><strong class="stat-record">${rec.bestHeadshots}</strong></div>
    `;
  }

  function syncSettingsUI(audioSettings, gfxSettings) {
    if (audioSettings) {
      elAudioMaster.value = String(Math.round(audioSettings.master * 100));
      elAudioMasterVal.textContent = `${Math.round(audioSettings.master * 100)}%`;
      elAudioSfx.value = String(Math.round(audioSettings.sfx * 100));
      elAudioSfxVal.textContent = `${Math.round(audioSettings.sfx * 100)}%`;
      if (elAudioMusic) {
        const m = Number.isFinite(audioSettings.music) ? audioSettings.music : 0.7;
        elAudioMusic.value = String(Math.round(m * 100));
        if (elAudioMusicVal) elAudioMusicVal.textContent = `${Math.round(m * 100)}%`;
      }
      elAudioAmbient.value = String(Math.round(audioSettings.ambient * 100));
      elAudioAmbientVal.textContent = `${Math.round(audioSettings.ambient * 100)}%`;
      elAudioMuted.checked = Boolean(audioSettings.muted);
    }
    if (gfxSettings) {
      elGfxQuality.value = gfxSettings.quality;
      elGfxShipBob.checked = Boolean(gfxSettings.shipBob);
      currentHudHidden = Boolean(gfxSettings.hudHidden);
      syncHudToggleLabels();
      if (elGfxBrightness) {
        const b = Number.isFinite(gfxSettings.brightness) ? gfxSettings.brightness : 1.12;
        elGfxBrightness.value = String(b);
        if (elGfxBrightnessVal) elGfxBrightnessVal.textContent = `${b.toFixed(2)}x`;
      }
    }
    syncControlsUI();
  }

  // -------------------------------------------------------------------------
  // Modals: Inventory, Safe Keypad, Fuse Panel
  // -------------------------------------------------------------------------
  function openInventory(inventorySet) {
    elInventoryGrid.innerHTML = '';
    const items = Array.from(inventorySet || []);
    if (items.length === 0) {
      elInventoryEmpty.classList.remove('hidden');
    } else {
      elInventoryEmpty.classList.add('hidden');
      for (const itemId of items) {
        const def = getResolvedItemDef(itemId, currentSafeCode) || ITEM_DEFS[itemId];
        if (!def) continue;
        const isNote = itemId.startsWith('note_');
        const card = document.createElement('div');
        card.className = 'inv-card' + (isNote ? ' clickable' : '');
        const badge = typeof def.icon === 'string' && def.icon.trim()
          ? def.icon
          : itemId.startsWith('note_')
          ? 'NOTA'
          : itemId.startsWith('fuse_')
          ? 'FUSÍVEL'
          : itemId.endsWith('_card')
          ? 'KEY'
          : '';
        card.innerHTML = `
          <div class="inv-icon inv-badge" aria-hidden="true">${badge}</div>
          <div class="inv-body">
            <div class="inv-name" style="color:${def.color || '#e6edf5'}">${def.name || ''}</div>
            <div class="inv-desc">${def.desc || ''}</div>
            ${isNote ? '<span class="inv-note-hint">Clique para ler</span>' : ''}
          </div>
        `;
        if (isNote) {
          card.addEventListener('click', () => openNoteReader(itemId));
        }
        elInventoryGrid.appendChild(card);
      }
    }
    elInventoryModal.classList.remove('hidden');
  }

  function closeInventory() {
    elInventoryModal.classList.add('hidden');
    elNoteReaderModal?.classList.add('hidden');
  }

  function openNoteReader(noteId) {
    const def = getResolvedItemDef(noteId, currentSafeCode) || ITEM_DEFS[noteId];
    if (!def || !elNoteReaderModal) return;
    elNoteReaderTitle.textContent = def.name;
    elNoteReaderBody.innerHTML = '';
    const bodyLines = typeof def.body === 'string' && def.body.trim().length > 0
      ? def.body.split('\n')
      : Array.isArray(def.lines) && def.lines.length > 0
      ? def.lines
      : [def.desc];
    for (const line of bodyLines) {
      const p = document.createElement('p');
      if (line.trim() === '') {
        p.className = 'note-gap';
        p.innerHTML = '&nbsp;';
      } else {
        p.textContent = line;
      }
      elNoteReaderBody.appendChild(p);
    }
    elNoteReaderModal.classList.remove('hidden');
  }

  function closeNoteReader() {
    elNoteReaderModal?.classList.add('hidden');
  }

  function showIntro(text) {
    if (!elIntroOverlay) return;
    elHud.classList.add('hidden');
    elIntroOverlay.classList.remove('hidden');
    if (typeof text === 'string') elIntroCaption.textContent = text;
  }

  function setIntroCaption(text) {
    if (elIntroCaption) elIntroCaption.textContent = text || '';
  }

  function setIntroFade(opacity) {
    if (elIntroFade) elIntroFade.style.opacity = String(Math.max(0, Math.min(1, opacity)));
  }

  function hideIntro() {
    elIntroOverlay?.classList.add('hidden');
    if (elIntroFade) elIntroFade.style.opacity = '0';
  }

  function showStorySubtitle(text, durationMs = 4500) {
    if (!elStorySubtitle) return;
    if (subtitleTimeout) clearTimeout(subtitleTimeout);
    if (!text) {
      elStorySubtitle.classList.add('hidden');
      elStorySubtitle.textContent = '';
      return;
    }
    elStorySubtitle.textContent = text;
    elStorySubtitle.classList.remove('hidden');
    subtitleTimeout = setTimeout(() => {
      elStorySubtitle.classList.add('hidden');
    }, durationMs);
  }

  function refreshKeypadDisplay() {
    elKeypadDisplay.textContent = keypadInput.padEnd(4, '-');
  }

  function openKeypad() {
    keypadInput = '';
    elKeypadStatus.textContent = 'Digite a senha de 4 dígitos';
    elKeypadStatus.className = 'modal-status';
    refreshKeypadDisplay();
    elKeypadModal.classList.remove('hidden');
  }

  function handleKeypadDigit(key) {
    if (key === 'C') {
      keypadInput = '';
      elKeypadStatus.textContent = 'Digite a senha de 4 dígitos';
      elKeypadStatus.className = 'modal-status';
      refreshKeypadDisplay();
      return;
    }
    if (key === 'OK') {
      if (keypadInput === currentSafeCode) {
        elKeypadStatus.textContent = 'CÓDIGO ACEITO! CARTÃO LIBERADO.';
        elKeypadStatus.className = 'modal-status ok';
        setTimeout(() => {
          elKeypadModal.classList.add('hidden');
          onSafeUnlocked?.();
        }, 320);
      } else {
        elKeypadStatus.textContent = 'SENHA INCORRETA';
        elKeypadStatus.className = 'modal-status err';
        onWrongCode?.();
        keypadInput = '';
        refreshKeypadDisplay();
      }
      return;
    }
    if (/^[0-9]$/.test(key) && keypadInput.length < 4) {
      keypadInput += key;
      refreshKeypadDisplay();
    }
  }

  const FUSE_META = {
    fuse_blue: { label: 'FUSÍVEL AZUL', color: '#3a86ff' },
    fuse_red: { label: 'FUSÍVEL VERMELHO', color: '#ff4d4f' },
    fuse_green: { label: 'FUSÍVEL VERDE', color: '#38d964' },
  };

  function openFusePanel(inventorySet) {
    fuseStep = 0;
    elFuseStatus.textContent = 'Encaixe na ordem: VERDE → AZUL → VERMELHO';
    elFuseStatus.className = 'modal-status';
    elFuseButtons.innerHTML = '';

    for (const fuseId of FUSE_SEQUENCE) {
      const meta = FUSE_META[fuseId];
      const hasFuse = inventorySet?.has(fuseId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fuse-btn';
      btn.dataset.fuseId = fuseId;
      btn.disabled = !hasFuse;
      btn.style.borderColor = hasFuse ? meta.color : 'rgba(120,152,184,0.25)';
      btn.innerHTML = `<span class="fuse-dot" style="background:${meta.color}"></span><span>${meta.label}${hasFuse ? '' : ' (NÃO COLETADO)'}</span>`;

      btn.addEventListener('click', () => {
        if (fuseId === FUSE_SEQUENCE[fuseStep]) {
          btn.classList.add('active');
          btn.disabled = true;
          fuseStep += 1;
          onFuseStep?.();
          if (fuseStep >= FUSE_SEQUENCE.length) {
            elFuseStatus.textContent = 'SEQUÊNCIA COMPLETA! GERADOR PRONTO.';
            elFuseStatus.className = 'modal-status ok';
            setTimeout(() => {
              elFuseModal.classList.add('hidden');
              onFuseComplete?.();
            }, 340);
          }
        } else {
          elFuseStatus.textContent = 'ORDEM ERRADA! REINICIANDO SEQUÊNCIA.';
          elFuseStatus.className = 'modal-status err';
          onWrongCode?.();
          setTimeout(() => openFusePanel(inventorySet), 420);
        }
      });

      elFuseButtons.appendChild(btn);
    }

    elFuseModal.classList.remove('hidden');
  }

  function closeModals() {
    elInventoryModal.classList.add('hidden');
    elMapModal?.classList.add('hidden');
    elNoteReaderModal?.classList.add('hidden');
    elKeypadModal.classList.add('hidden');
    elFuseModal.classList.add('hidden');
    elSaveLoadModal?.classList.add('hidden');
    elTutorialModal?.classList.add('hidden');
  }

  function openTutorial({ preIntro = false } = {}) {
    if (!elTutorialModal) return;
    if (elBtnTutorialContinue) {
      elBtnTutorialContinue.textContent = preIntro
        ? 'CONTINUAR [ENTER / ESPAÇO]'
        : 'FECHAR [H / ESC]';
    }
    elTutorialModal.classList.remove('hidden');
  }

  function closeTutorial() {
    elTutorialModal?.classList.add('hidden');
  }

  function openMap(objectiveText = '') {
    if (!elMapModal) return;
    if (elFullMapObjective) elFullMapObjective.textContent = objectiveText;
    elMapModal.classList.remove('hidden');
  }

  function closeMap() {
    elMapModal?.classList.add('hidden');
  }

  function isInventoryOpen() { return !elInventoryModal.classList.contains('hidden'); }
  function isMapOpen() { return elMapModal ? !elMapModal.classList.contains('hidden') : false; }
  function isNoteReaderOpen() { return elNoteReaderModal ? !elNoteReaderModal.classList.contains('hidden') : false; }
  function isKeypadOpen() { return !elKeypadModal.classList.contains('hidden'); }
  function isFuseOpen() { return !elFuseModal.classList.contains('hidden'); }
  function isSaveLoadOpen() { return elSaveLoadModal ? !elSaveLoadModal.classList.contains('hidden') : false; }
  function isTutorialOpen() { return elTutorialModal ? !elTutorialModal.classList.contains('hidden') : false; }
  function isExtrasOpen() { return elExtrasOverlay ? !elExtrasOverlay.classList.contains('hidden') : false; }
  function isCreditsOpen() { return elCreditsOverlay ? !elCreditsOverlay.classList.contains('hidden') : false; }
  function isPauseOpen() { return !elPauseMenu.classList.contains('hidden'); }
  function isModalOpen() { return isInventoryOpen() || isMapOpen() || isNoteReaderOpen() || isKeypadOpen() || isFuseOpen() || isSaveLoadOpen() || isTutorialOpen(); }

  // -------------------------------------------------------------------------
  // HUD Feedback
  // -------------------------------------------------------------------------
  function setDamageVignette(opacity) {
    const q = Math.round(opacity * 100) / 100;
    if (elDamageVignette && q !== lastDamageVignette) {
      lastDamageVignette = q;
      elDamageVignette.style.opacity = String(q);
    }
  }

  function setColdVignette(opacity) {
    const q = Math.round(opacity * 100) / 100;
    if (elColdVignette && q !== lastColdVignette) {
      lastColdVignette = q;
      elColdVignette.style.opacity = String(q);
    }
  }

  function showHitmarker(zone) {
    elHitmarker.classList.remove('hidden');
    elHitmarker.classList.toggle('head', zone === 'head');
    elHitmarker.classList.toggle('kill', zone === 'kill');
    if (hitmarkerTimeout) clearTimeout(hitmarkerTimeout);
    hitmarkerTimeout = setTimeout(() => elHitmarker.classList.add('hidden'), zone === 'head' || zone === 'kill' ? 180 : 120);
  }

  function showFeedback(text, cls = 'body', durationMs = 900) {
    elHitFeedback.textContent = text;
    elHitFeedback.className = cls;
    if (feedbackTimeout) clearTimeout(feedbackTimeout);
    feedbackTimeout = setTimeout(() => elHitFeedback.classList.add('hidden'), durationMs);
  }

  function setInteractPrompt(interact) {
    const text = interact ? interact.text : '';
    const cls = interact ? (interact.cls || 'info') : 'hidden';
    if (text === lastPromptText && cls === lastPromptCls) return;
    lastPromptText = text;
    lastPromptCls = cls;
    elInteractPrompt.className = cls;
    elInteractPrompt.textContent = text;
  }

  function updateHUD({
    sectorLabel,
    objectiveText,
    progressSector = '',
    progressBadge = '',
    progressGoal = '',
    state,
    flashlightOn,
    playerHP,
    armor = 0,
    stamina = 100,
    staminaExhausted = false,
    ammo,
    reserveAmmo,
    isAiming,
    gameOver,
    missionComplete,
    reloadProgress,
    weapon = 'pistol',
    weaponLabel = 'PISTOLA',
    weaponSlot = 2,
    ownedWeapons = [],
    infiniteAmmo = false,
    pointerLocked,
  }) {
    if (!hudCache.hudShown) {
      elHud.classList.remove('hidden');
      hudCache.hudShown = true;
    }
    if (elSectorName && hudCache.sectorLabel !== sectorLabel) {
      hudCache.sectorLabel = sectorLabel;
      elSectorName.textContent = sectorLabel;
    }
    if (elObjectiveText && hudCache.objectiveText !== objectiveText) {
      hudCache.objectiveText = objectiveText;
      elObjectiveText.textContent = objectiveText;
    }
    if (elHudProgressSector && hudCache.progressSector !== progressSector) {
      hudCache.progressSector = progressSector;
      elHudProgressSector.textContent = progressSector;
    }
    if (elHudProgressBadge && hudCache.progressBadge !== progressBadge) {
      hudCache.progressBadge = progressBadge;
      elHudProgressBadge.textContent = progressBadge;
    }
    if (elHudProgressGoal && hudCache.progressGoal !== progressGoal) {
      hudCache.progressGoal = progressGoal;
      elHudProgressGoal.textContent = progressGoal;
    }
    if (elFullMapObjective && isMapOpen() && hudCache.mapObjectiveText !== objectiveText) {
      hudCache.mapObjectiveText = objectiveText;
      elFullMapObjective.textContent = objectiveText;
    }

    if (hudCache.state !== state) {
      hudCache.state = state;
      elStateBadge.textContent = state;
      elStateBadge.className =
        state === 'RECARREGANDO'
          ? 'reloading'
          : state === 'MIRANDO'
          ? 'aiming'
          : '';
    }

    const flashKey = formatKeyCode(controls.keybinds.flashlight);
    const flashText = `[${flashKey}] ${flashlightOn ? 'ON' : 'OFF'}`;
    if (hudCache.flashText !== flashText) {
      hudCache.flashText = flashText;
      elFlashlightBadge.textContent = flashText;
      elFlashlightBadge.className = flashlightOn ? 'on' : 'off';
    }

    const hp = Math.max(0, Math.round(playerHP));
    if (hudCache.hp !== hp) {
      hudCache.hp = hp;
      elHPValue.textContent = String(hp);
      elHPFill.style.width = `${hp}%`;
      elHPFill.classList.toggle('warn', hp <= 60 && hp > 30);
      elHPFill.classList.toggle('danger', hp <= 30);
    }

    const ar = Math.max(0, Math.min(100, Math.round(armor)));
    if (hudCache.ar !== ar) {
      hudCache.ar = ar;
      if (elArmorValue) elArmorValue.textContent = String(ar);
      if (elArmorFill) elArmorFill.style.width = `${ar}%`;
    }

    const st = Math.max(0, Math.min(100, Math.round(stamina)));
    const stEx = Boolean(staminaExhausted);
    if (hudCache.st !== st || hudCache.stEx !== stEx) {
      hudCache.st = st;
      hudCache.stEx = stEx;
      if (elStaminaValue) elStaminaValue.textContent = String(st);
      if (elStaminaFill) {
        elStaminaFill.style.width = `${st}%`;
        elStaminaFill.classList.toggle('exhausted', stEx);
      }
    }

    const ammoText = infiniteAmmo ? '∞' : String(ammo);
    const ammoEmpty = !infiniteAmmo && ammo === 0;
    if (hudCache.ammoText !== ammoText || hudCache.ammoEmpty !== ammoEmpty) {
      hudCache.ammoText = ammoText;
      hudCache.ammoEmpty = ammoEmpty;
      elAmmoCurrent.textContent = ammoText;
      elAmmoCurrent.classList.toggle('empty', ammoEmpty);
    }
    const resText = infiniteAmmo ? '' : String(reserveAmmo);
    if (hudCache.resText !== resText) {
      hudCache.resText = resText;
      elAmmoReserve.textContent = resText;
    }
    const sepHidden = Boolean(infiniteAmmo);
    if (hudCache.sepHidden !== sepHidden) {
      hudCache.sepHidden = sepHidden;
      if (elAmmoSep) elAmmoSep.style.display = sepHidden ? 'none' : '';
    }
    const weaponText = `[${weaponSlot}] ${weaponLabel}`;
    if (hudCache.weaponText !== weaponText) {
      hudCache.weaponText = weaponText;
      if (elWeaponName) elWeaponName.textContent = weaponText;
    }
    if (elWeaponSlots) {
      const slotsKey = `${weapon}:${ownedWeapons.join(',')}`;
      if (hudCache.slotsKey !== slotsKey) {
        hudCache.slotsKey = slotsKey;
        const html = [1, 2, 3, 4, 5, 6]
          .map((n) => {
            const id = ['knife', 'pistol', 'shotgun', 'smg', 'bat', 'rifle'][n - 1];
            const cls = [ownedWeapons.includes(id) ? 'own' : '', id === weapon ? 'active' : ''].filter(Boolean).join(' ');
            return `<i class="${cls}">${n}</i>`;
          })
          .join('');
        elWeaponSlots.innerHTML = html;
      }
    }

    const blocked = gameOver || missionComplete || isModalOpen() || isPauseOpen();
    const chActive = !blocked && isAiming && state !== 'RECARREGANDO';
    if (hudCache.chActive !== chActive) {
      hudCache.chActive = chActive;
      elCrosshair.classList.toggle('active', chActive);
    }
    const relActive = !blocked && state === 'RECARREGANDO';
    if (hudCache.relActive !== relActive) {
      hudCache.relActive = relActive;
      elReloadBar.classList.toggle('active', relActive);
    }
    const relPct = Math.round(reloadProgress * 100);
    if (hudCache.relPct !== relPct) {
      hudCache.relPct = relPct;
      elReloadFill.style.width = `${relPct}%`;
    }

    if (elLockHint && hudCache.pointerLocked !== pointerLocked) {
      hudCache.pointerLocked = pointerLocked;
      elLockHint.classList.toggle('locked', pointerLocked);
      elLockHint.textContent = pointerLocked ? 'Câmera travada' : 'Clique no canvas p/ travar câmera';
    }
  }

  // -------------------------------------------------------------------------
  // Event Listeners
  // -------------------------------------------------------------------------
  // Start Menu buttons
  elBtnContinue?.addEventListener('click', () => {
    if (getLatestSaveSlot()) onContinue?.();
  });
  document.getElementById('btn-start').addEventListener('click', () => {
    if (!qaMode && getLatestSaveSlot() && elNewGameConfirm) {
      elNewGameConfirm.classList.remove('hidden');
      return;
    }
    elNewGameConfirm?.classList.add('hidden');
    onStart?.();
  });
  document.getElementById('btn-confirm-new-game')?.addEventListener('click', () => {
    elNewGameConfirm?.classList.add('hidden');
    onStart?.();
  });
  document.getElementById('btn-cancel-new-game')?.addEventListener('click', () => {
    elNewGameConfirm?.classList.add('hidden');
  });
  document.getElementById('btn-load-menu')?.addEventListener('click', () => {
    elNewGameConfirm?.classList.add('hidden');
    openSaveLoadModal('load', true);
  });
  document.getElementById('btn-start-settings').addEventListener('click', () => {
    elNewGameConfirm?.classList.add('hidden');
    elStartMenu.classList.add('hidden');
    showPauseMenu(true, 'audio', true);
  });
  document.getElementById('btn-extras')?.addEventListener('click', () => {
    elNewGameConfirm?.classList.add('hidden');
    elStartMenu.classList.add('hidden');
    showExtras(true);
    onOpenExtras?.();
  });
  document.getElementById('btn-credits')?.addEventListener('click', () => {
    elNewGameConfirm?.classList.add('hidden');
    showCredits(true);
  });
  document.getElementById('btn-credits-back')?.addEventListener('click', () => {
    showCredits(false);
  });
  document.getElementById('btn-extras-prev')?.addEventListener('click', () => onExtrasStep?.(-1));
  document.getElementById('btn-extras-next')?.addEventListener('click', () => onExtrasStep?.(1));
  document.getElementById('btn-extras-back')?.addEventListener('click', () => {
    showExtras(false);
    elStartMenu.classList.remove('hidden');
    refreshContinueButton();
    onCloseExtras?.();
  });
  document.getElementById('btn-close-save-load')?.addEventListener('click', () => closeSaveLoadModal(true));

  for (const btn of elOptTabBtns) {
    btn.addEventListener('click', () => showPauseTab(btn.dataset.optTab));
  }

  document.getElementById('btn-resume').addEventListener('click', () => onResume?.());
  document.getElementById('btn-tab-save')?.addEventListener('click', () => openSaveLoadModal('save', false));
  document.getElementById('btn-tab-load-pause')?.addEventListener('click', () => openSaveLoadModal('load', false));
  document.getElementById('btn-tab-controls').addEventListener('click', () => showPauseTab('controls'));
  elBtnTabTutorial?.addEventListener('click', () => onOpenTutorial?.());
  elBtnTutorialContinue?.addEventListener('click', () => onCloseTutorial?.());
  document.getElementById('btn-tab-audio').addEventListener('click', () => showPauseTab('audio'));
  document.getElementById('btn-tab-graphics').addEventListener('click', () => showPauseTab('graphics'));
  document.getElementById('btn-restart-pause').addEventListener('click', () => onRestart?.());
  document.getElementById('btn-to-menu').addEventListener('click', () => onReturnToMenu?.());

  document.querySelectorAll('[data-pause-back]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (pauseOpenedFromStart) {
        showPauseMenu(false);
      } else {
        showPauseTab('main');
      }
    });
  });

  // Audio sliders
  const emitAudio = () => {
    const master = Number(elAudioMaster.value) / 100;
    const sfx = Number(elAudioSfx.value) / 100;
    const music = elAudioMusic ? Number(elAudioMusic.value) / 100 : 0.7;
    const ambient = Number(elAudioAmbient.value) / 100;
    const muted = elAudioMuted.checked;
    elAudioMasterVal.textContent = `${elAudioMaster.value}%`;
    elAudioSfxVal.textContent = `${elAudioSfx.value}%`;
    if (elAudioMusicVal && elAudioMusic) elAudioMusicVal.textContent = `${elAudioMusic.value}%`;
    elAudioAmbientVal.textContent = `${elAudioAmbient.value}%`;
    onAudioChange?.({ master, sfx, music, ambient, muted });
  };
  elAudioMaster.addEventListener('input', emitAudio);
  elAudioSfx.addEventListener('input', emitAudio);
  elAudioMusic?.addEventListener('input', emitAudio);
  elAudioAmbient.addEventListener('input', emitAudio);
  elAudioMuted.addEventListener('change', emitAudio);

  // Subtle hover/click audio feedback on menu & modal buttons
  const UI_BTN_SELECTOR = '.menu-nav-btn, .btn-primary, .btn-secondary, .btn-danger, .diff-btn, .opt-tab-btn';
  document.addEventListener('mouseover', (e) => {
    const btn = e.target?.closest?.(UI_BTN_SELECTOR);
    if (!btn || btn.disabled) return;
    if (e.relatedTarget && btn.contains(e.relatedTarget)) return;
    onMenuHover?.();
  });
  document.addEventListener('click', (e) => {
    const btn = e.target?.closest?.(UI_BTN_SELECTOR);
    if (!btn || btn.disabled) return;
    onMenuClick?.();
  });

  // Graphics controls
  const emitGfx = () => {
    const brightness = elGfxBrightness ? Number(elGfxBrightness.value) : 1.12;
    if (elGfxBrightnessVal) elGfxBrightnessVal.textContent = `${brightness.toFixed(2)}x`;
    onGraphicsChange?.({
      quality: elGfxQuality.value,
      shipBob: elGfxShipBob.checked,
      brightness,
      hudHidden: currentHudHidden,
    });
  };
  elGfxQuality.addEventListener('change', emitGfx);
  elGfxShipBob.addEventListener('change', emitGfx);
  elGfxBrightness?.addEventListener('input', emitGfx);
  const toggleHudOption = () => {
    currentHudHidden = !currentHudHidden;
    syncHudToggleLabels();
    emitGfx();
  };
  elBtnToggleHudPause?.addEventListener('click', toggleHudOption);
  elBtnToggleHudGfx?.addEventListener('click', toggleHudOption);

  // Mouse controls
  elMouseSensitivity?.addEventListener('input', () => {
    controls.sensitivity = Math.min(2.5, Math.max(0.2, Number(elMouseSensitivity.value)));
    if (elMouseSensVal) elMouseSensVal.textContent = `${controls.sensitivity.toFixed(1)}x`;
    onControlsChange?.(controls);
  });
  elMouseInvertX?.addEventListener('change', () => {
    controls.invertX = elMouseInvertX.checked;
    onControlsChange?.(controls);
  });
  elMouseInvertY?.addEventListener('change', () => {
    controls.invertY = elMouseInvertY.checked;
    onControlsChange?.(controls);
  });

  elResetControls?.addEventListener('click', () => {
    const defaults = cloneDefaultControls();
    controls.keybinds = { ...defaults.keybinds };
    controls.sensitivity = defaults.sensitivity;
    controls.invertX = defaults.invertX;
    controls.invertY = defaults.invertY;
    listeningAction = null;
    onControlsChange?.(controls);
    syncControlsUI();
    showControlsNotice('Controles restaurados para o padrão.');
  });

  // Difficulty selector on start menu
  const diffButtons = Array.from(document.querySelectorAll('.diff-btn'));
  let currentDifficulty = Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, difficulty)
    ? difficulty
    : 'normal';
  function syncDifficultyUI(diffKey = currentDifficulty) {
    currentDifficulty = Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, diffKey)
      ? diffKey
      : 'normal';
    for (const btn of diffButtons) {
      btn.classList.toggle('active', btn.dataset.diff === currentDifficulty);
    }
  }
  for (const btn of diffButtons) {
    btn.addEventListener('click', () => {
      const nextDiff = btn.dataset.diff;
      if (!Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, nextDiff)) return;
      syncDifficultyUI(nextDiff);
      onDifficultyChange?.(nextDiff);
    });
  }
  syncDifficultyUI(currentDifficulty);

  // Reset records button
  const elResetRecords = document.getElementById('btn-reset-records');
  const elRecordsNotice = document.getElementById('records-notice');
  elResetRecords?.addEventListener('click', () => {
    onResetRecords?.();
    if (elRecordsNotice) {
      elRecordsNotice.textContent = 'Recordes zerados.';
      setTimeout(() => {
        if (elRecordsNotice.textContent === 'Recordes zerados.') elRecordsNotice.textContent = '';
      }, 3000);
    }
  });

  // Modals close / keypad / restart
  document.getElementById('btn-close-inventory').addEventListener('click', () => closeInventory());
  document.getElementById('btn-close-map')?.addEventListener('click', () => closeMap());
  document.getElementById('btn-close-note-reader')?.addEventListener('click', () => closeNoteReader());
  elSkipIntroBtn?.addEventListener('click', () => onSkipIntro?.());
  document.getElementById('btn-close-keypad').addEventListener('click', () => elKeypadModal.classList.add('hidden'));
  document.getElementById('btn-close-fuse').addEventListener('click', () => elFuseModal.classList.add('hidden'));
  document.querySelectorAll('.kp-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleKeypadDigit(btn.dataset.key));
  });
  document.getElementById('restart-btn').addEventListener('click', () => onRestart?.());
  document.getElementById('btn-play-again').addEventListener('click', () => onRestart?.());

  updateControlsHints();

  return {
    el: { minimap: elMinimap, radar: elRadar, fullMap: elFullMap, extrasStage: elExtrasStage },
    syncSettingsUI,
    syncControlsUI,
    syncDifficultyUI,
    showStartMenu,
    refreshContinueButton,
    openSaveLoadModal,
    closeSaveLoadModal,
    showExtras,
    updateExtrasInfo,
    showCredits,
    updateStartRecord,
    updateBossHUD,
    showPauseMenu,
    showGameOver,
    showMissionComplete,
    openInventory,
    closeInventory,
    openMap,
    closeMap,
    openTutorial,
    closeTutorial,
    getMapViewFloor,
    setMapViewFloor,
    syncMapFloorTabs,
    openNoteReader,
    closeNoteReader,
    showIntro,
    setIntroCaption,
    setIntroFade,
    hideIntro,
    showStorySubtitle,
    openKeypad,
    openFusePanel,
    setRunSafeCode,
    closeModals,
    handleKeypadDigit,
    handleRebindKey,
    isListeningForKey,
    cancelListening,
    isInventoryOpen,
    isMapOpen,
    isNoteReaderOpen,
    isKeypadOpen,
    isFuseOpen,
    isSaveLoadOpen,
    isTutorialOpen,
    isExtrasOpen,
    isCreditsOpen,
    isPauseOpen,
    isModalOpen,
    showUpdateToast,
    hideUpdateToast,
    isUpdateToastVisible,
    showGamepadToast,
    updateGamepadStatus,
    handleGamepadMenuNav,
    clearGamepadFocus,
    setDamageVignette,
    setColdVignette,
    showHitmarker,
    showFeedback,
    setInteractPrompt,
    updateHUD,
  };
}

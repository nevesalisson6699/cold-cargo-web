// UI & Modal Manager: Start Menu, Pause, Remappable Controls, Audio/Graphics Settings,
// Inventory, Safe Keypad, Fuse Panel, HUD, Game Over, Mission Complete & Local Records

import { ITEM_DEFS, SAFE_CODE, FUSE_SEQUENCE } from './puzzles.js?v=8';

const GFX_STORAGE_KEY = 'cold_cargo_gfx_v1';
const CONTROLS_STORAGE_KEY = 'cold_cargo_controls_v1';
const RECORDS_STORAGE_KEY = 'cold_cargo_records_v1';
const DIFFICULTY_STORAGE_KEY = 'cold_cargo_difficulty_v1';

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
    if (!raw) return { quality: 'medium', shipBob: true };
    const parsed = JSON.parse(raw);
    const quality = ['low', 'medium', 'high'].includes(parsed.quality) ? parsed.quality : 'medium';
    const shipBob = typeof parsed.shipBob === 'boolean' ? parsed.shipBob : true;
    return { quality, shipBob };
  } catch {
    return { quality: 'medium', shipBob: true };
  }
}

export function saveGraphicsSettings(settings) {
  try {
    localStorage.setItem(GFX_STORAGE_KEY, JSON.stringify({
      quality: settings.quality,
      shipBob: Boolean(settings.shipBob),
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
  onStart,
  onResume,
  onRestart,
  onReturnToMenu,
  onAudioChange,
  onGraphicsChange,
  onControlsChange,
  onDifficultyChange,
  onResetRecords,
  onSkipIntro,
  onSafeUnlocked,
  onWrongCode,
  onFuseStep,
  onFuseComplete,
}) {
  const elHud = document.getElementById('hud');
  const elStartMenu = document.getElementById('start-menu');
  const elStartRecord = document.getElementById('start-record');
  const elBossHud = document.getElementById('boss-hud');
  const elBossHpFill = document.getElementById('boss-hp-fill');
  const elPauseMenu = document.getElementById('pause-menu');
  const elPauseMain = document.getElementById('pause-main');
  const elPauseControls = document.getElementById('pause-controls');
  const elPauseAudio = document.getElementById('pause-audio');
  const elPauseGraphics = document.getElementById('pause-graphics');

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
  const elRadar = document.getElementById('radar');
  const elMinimap = document.getElementById('minimap');

  // Audio controls
  const elAudioMaster = document.getElementById('audio-master');
  const elAudioMasterVal = document.getElementById('audio-master-val');
  const elAudioSfx = document.getElementById('audio-sfx');
  const elAudioSfxVal = document.getElementById('audio-sfx-val');
  const elAudioAmbient = document.getElementById('audio-ambient');
  const elAudioAmbientVal = document.getElementById('audio-ambient-val');
  const elAudioMuted = document.getElementById('audio-muted');

  // Graphics controls
  const elGfxQuality = document.getElementById('gfx-quality');
  const elGfxShipBob = document.getElementById('gfx-ship-bob');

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
    if (tab === 'controls') syncControlsUI();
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
    if (visible) {
      elHud.classList.add('hidden');
      updateStartRecord();
    }
  }

  function showPauseMenu(visible, tab = 'main', fromStart = false) {
    if (visible) {
      pauseOpenedFromStart = Boolean(fromStart);
      elPauseMenu.classList.remove('hidden');
      showPauseTab(tab);
    } else {
      listeningAction = null;
      showControlsNotice('');
      elPauseMenu.classList.add('hidden');
      if (pauseOpenedFromStart) {
        pauseOpenedFromStart = false;
        elStartMenu.classList.remove('hidden');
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
      elAudioAmbient.value = String(Math.round(audioSettings.ambient * 100));
      elAudioAmbientVal.textContent = `${Math.round(audioSettings.ambient * 100)}%`;
      elAudioMuted.checked = Boolean(audioSettings.muted);
    }
    if (gfxSettings) {
      elGfxQuality.value = gfxSettings.quality;
      elGfxShipBob.checked = Boolean(gfxSettings.shipBob);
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
        const def = ITEM_DEFS[itemId];
        if (!def) continue;
        const isNote = itemId.startsWith('note_');
        const card = document.createElement('div');
        card.className = 'inv-card' + (isNote ? ' clickable' : '');
        card.innerHTML = `
          <div class="inv-icon">${def.icon}</div>
          <div>
            <div class="inv-name" style="color:${def.color}">${def.name}</div>
            <div class="inv-desc">${def.desc}</div>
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
    const def = ITEM_DEFS[noteId];
    if (!def || !elNoteReaderModal) return;
    elNoteReaderTitle.textContent = def.name;
    elNoteReaderBody.innerHTML = '';
    const lines = Array.isArray(def.lines) && def.lines.length > 0 ? def.lines : [def.desc];
    for (const line of lines.slice(0, 4)) {
      const p = document.createElement('p');
      p.textContent = line;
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
      if (keypadInput === SAFE_CODE) {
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
    elFuseStatus.textContent = 'Encaixe na ordem: AZUL → VERMELHO → VERDE';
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
  function isPauseOpen() { return !elPauseMenu.classList.contains('hidden'); }
  function isModalOpen() { return isInventoryOpen() || isMapOpen() || isNoteReaderOpen() || isKeypadOpen() || isFuseOpen(); }

  // -------------------------------------------------------------------------
  // HUD Feedback
  // -------------------------------------------------------------------------
  function setDamageVignette(opacity) {
    if (elDamageVignette) elDamageVignette.style.opacity = String(opacity);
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
    if (!interact) {
      elInteractPrompt.className = 'hidden';
      elInteractPrompt.textContent = '';
      return;
    }
    elInteractPrompt.textContent = interact.text;
    elInteractPrompt.className = interact.cls || 'info';
  }

  function updateHUD({
    sectorLabel,
    objectiveText,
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
    elHud.classList.remove('hidden');
    if (elSectorName) elSectorName.textContent = sectorLabel;
    if (elObjectiveText) elObjectiveText.textContent = objectiveText;
    if (elFullMapObjective && isMapOpen()) elFullMapObjective.textContent = objectiveText;

    elStateBadge.textContent = state;
    elStateBadge.className =
      state === 'RECARREGANDO'
        ? 'reloading'
        : state === 'MIRANDO'
        ? 'aiming'
        : '';

    const flashKey = formatKeyCode(controls.keybinds.flashlight);
    elFlashlightBadge.textContent = `[${flashKey}] ${flashlightOn ? 'ON' : 'OFF'}`;
    elFlashlightBadge.className = flashlightOn ? 'on' : 'off';

    const hp = Math.max(0, Math.round(playerHP));
    elHPValue.textContent = String(hp);
    elHPFill.style.width = `${hp}%`;
    elHPFill.classList.toggle('warn', hp <= 60 && hp > 30);
    elHPFill.classList.toggle('danger', hp <= 30);

    const ar = Math.max(0, Math.min(100, Math.round(armor)));
    if (elArmorValue) elArmorValue.textContent = String(ar);
    if (elArmorFill) elArmorFill.style.width = `${ar}%`;

    const st = Math.max(0, Math.min(100, Math.round(stamina)));
    if (elStaminaValue) elStaminaValue.textContent = String(st);
    if (elStaminaFill) {
      elStaminaFill.style.width = `${st}%`;
      elStaminaFill.classList.toggle('exhausted', Boolean(staminaExhausted));
    }

    elAmmoCurrent.textContent = infiniteAmmo ? '∞' : String(ammo);
    elAmmoCurrent.classList.toggle('empty', !infiniteAmmo && ammo === 0);
    elAmmoReserve.textContent = infiniteAmmo ? '' : String(reserveAmmo);
    if (elAmmoSep) elAmmoSep.style.display = infiniteAmmo ? 'none' : '';
    if (elWeaponName) elWeaponName.textContent = `[${weaponSlot}] ${weaponLabel}`;
    if (elWeaponSlots) {
      const html = [1, 2, 3, 4]
        .map((n) => {
          const id = ['knife', 'pistol', 'shotgun', 'smg'][n - 1];
          const cls = [ownedWeapons.includes(id) ? 'own' : '', id === weapon ? 'active' : ''].filter(Boolean).join(' ');
          return `<i class="${cls}">${n}</i>`;
        })
        .join('');
      if (elWeaponSlots.dataset.html !== html) {
        elWeaponSlots.innerHTML = html;
        elWeaponSlots.dataset.html = html;
      }
    }

    const blocked = gameOver || missionComplete || isModalOpen() || isPauseOpen();
    elCrosshair.classList.toggle('active', !blocked && isAiming && state !== 'RECARREGANDO');
    elReloadBar.classList.toggle('active', !blocked && state === 'RECARREGANDO');
    elReloadFill.style.width = `${Math.round(reloadProgress * 100)}%`;

    if (elLockHint) {
      elLockHint.classList.toggle('locked', pointerLocked);
      elLockHint.textContent = pointerLocked ? 'Câmera travada' : 'Clique no canvas p/ travar câmera';
    }
  }

  // -------------------------------------------------------------------------
  // Event Listeners
  // -------------------------------------------------------------------------
  document.getElementById('btn-start').addEventListener('click', () => onStart?.());
  document.getElementById('btn-start-settings').addEventListener('click', () => {
    elStartMenu.classList.add('hidden');
    showPauseMenu(true, 'controls', true);
  });

  document.getElementById('btn-resume').addEventListener('click', () => onResume?.());
  document.getElementById('btn-tab-controls').addEventListener('click', () => showPauseTab('controls'));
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
    const ambient = Number(elAudioAmbient.value) / 100;
    const muted = elAudioMuted.checked;
    elAudioMasterVal.textContent = `${elAudioMaster.value}%`;
    elAudioSfxVal.textContent = `${elAudioSfx.value}%`;
    elAudioAmbientVal.textContent = `${elAudioAmbient.value}%`;
    onAudioChange?.({ master, sfx, ambient, muted });
  };
  elAudioMaster.addEventListener('input', emitAudio);
  elAudioSfx.addEventListener('input', emitAudio);
  elAudioAmbient.addEventListener('input', emitAudio);
  elAudioMuted.addEventListener('change', emitAudio);

  // Graphics controls
  const emitGfx = () => {
    onGraphicsChange?.({
      quality: elGfxQuality.value,
      shipBob: elGfxShipBob.checked,
    });
  };
  elGfxQuality.addEventListener('change', emitGfx);
  elGfxShipBob.addEventListener('change', emitGfx);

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
    el: { minimap: elMinimap, radar: elRadar, fullMap: elFullMap },
    syncSettingsUI,
    syncControlsUI,
    syncDifficultyUI,
    showStartMenu,
    updateStartRecord,
    updateBossHUD,
    showPauseMenu,
    showGameOver,
    showMissionComplete,
    openInventory,
    closeInventory,
    openMap,
    closeMap,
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
    isPauseOpen,
    isModalOpen,
    setDamageVignette,
    showHitmarker,
    showFeedback,
    setInteractPrompt,
    updateHUD,
  };
}

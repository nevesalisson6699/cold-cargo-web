// Native Gamepad API Manager (Xbox 360/One/Series, DualShock 4, 8BitDo/GameSir & Generic USB/PS2)
// Zero external dependencies, safe bounds checks, deadzone rescaling & dual standard/generic mapping.

const STICK_DEADZONE = 0.18;
const TRIGGER_DEADZONE = 0.10;
const MENU_REPEAT_SEC = 0.22;

function applyDeadzone(val, dz = STICK_DEADZONE) {
  if (!Number.isFinite(val)) return 0;
  const abs = Math.abs(val);
  if (abs <= dz) return 0;
  const scaled = (abs - dz) / (1 - dz);
  return Math.max(-1, Math.min(1, Math.sign(val) * scaled));
}

function readAxis(axes, idx) {
  if (!axes || idx < 0 || idx >= axes.length) return 0;
  const v = axes[idx];
  return Number.isFinite(v) ? v : 0;
}

function readBtnValue(buttons, idx) {
  if (!buttons || idx < 0 || idx >= buttons.length) return 0;
  const b = buttons[idx];
  if (!b) return 0;
  if (typeof b === 'number') return b;
  if (typeof b.value === 'number' && Number.isFinite(b.value)) return b.value;
  return b.pressed ? 1 : 0;
}

function readBtnPressed(buttons, idx, threshold = 0.5) {
  if (!buttons || idx < 0 || idx >= buttons.length) return false;
  const b = buttons[idx];
  if (!b) return false;
  if (typeof b === 'number') return b >= threshold;
  if (b.pressed) return true;
  return typeof b.value === 'number' && b.value >= threshold;
}

function cleanName(id) {
  if (!id || typeof id !== 'string') return 'Controle USB';
  return id.replace(/\s*\(STANDARD GAMEPAD.*?\)/i, '').trim().slice(0, 48) || 'Controle USB';
}

export function createGamepadManager({ onConnect, onDisconnect } = {}) {
  let activeIndex = -1;
  let activeId = '';
  let activeMapping = '';
  let lastConnected = false;

  const prev = {
    fire: false,
    interact: false,
    dodge: false,
    reload: false,
    nextWeapon: false,
    flashlight: false,
    map: false,
    pause: false,
    dpadUp: false,
    dpadDown: false,
    dpadLeft: false,
    dpadRight: false,
  };

  let menuRepeatTimer = 0;
  let lastMenuDir = null;

  function findActiveGamepad() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    let list;
    try {
      list = navigator.getGamepads();
    } catch {
      return null;
    }
    if (!list) return null;

    if (activeIndex >= 0 && list[activeIndex] && list[activeIndex].connected) {
      return list[activeIndex];
    }
    for (let i = 0; i < list.length; i++) {
      const gp = list[i];
      if (gp && gp.connected) {
        activeIndex = gp.index;
        return gp;
      }
    }
    return null;
  }

  function handleConnected(e) {
    const gp = e?.gamepad;
    if (!gp) return;
    activeIndex = gp.index;
    activeId = cleanName(gp.id);
    activeMapping = gp.mapping === 'standard' ? 'standard' : 'generic';
    lastConnected = true;
    onConnect?.({ connected: true, id: activeId, mapping: activeMapping });
  }

  function handleDisconnected(e) {
    const gp = e?.gamepad;
    if (gp && gp.index !== activeIndex) return;
    const prevName = activeId || 'Controle';
    activeIndex = -1;
    const fallback = findActiveGamepad();
    if (fallback) {
      activeIndex = fallback.index;
      activeId = cleanName(fallback.id);
      activeMapping = fallback.mapping === 'standard' ? 'standard' : 'generic';
      lastConnected = true;
      onConnect?.({ connected: true, id: activeId, mapping: activeMapping });
    } else {
      activeId = '';
      activeMapping = '';
      lastConnected = false;
      Object.keys(prev).forEach((k) => { prev[k] = false; });
      onDisconnect?.({ connected: false, id: prevName, mapping: '' });
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('gamepadconnected', handleConnected);
    window.addEventListener('gamepaddisconnected', handleDisconnected);
  }

  // Initial silent probe (in case controller was already plugged in before page load)
  const initialGp = findActiveGamepad();
  if (initialGp) {
    activeId = cleanName(initialGp.id);
    activeMapping = initialGp.mapping === 'standard' ? 'standard' : 'generic';
    lastConnected = true;
  }

  function getInfo() {
    return {
      connected: lastConnected,
      id: activeId,
      mapping: activeMapping,
    };
  }

  function poll(dt = 0.016) {
    const gp = findActiveGamepad();
    if (!gp) {
      if (lastConnected) {
        const oldName = activeId || 'Controle';
        activeIndex = -1;
        activeId = '';
        activeMapping = '';
        lastConnected = false;
        Object.keys(prev).forEach((k) => { prev[k] = false; });
        onDisconnect?.({ connected: false, id: oldName, mapping: '' });
      }
      menuRepeatTimer = 0;
      lastMenuDir = null;
      return {
        connected: false,
        id: '',
        mapping: '',
        moveX: 0,
        moveY: 0,
        lookX: 0,
        lookY: 0,
        aim: false,
        fireHeld: false,
        fireJustPressed: false,
        sprint: false,
        interact: false,
        dodge: false,
        reload: false,
        nextWeapon: false,
        flashlight: false,
        map: false,
        pause: false,
        dpadUp: false,
        dpadDown: false,
        dpadLeft: false,
        dpadRight: false,
        menuNav: null,
      };
    }

    const mapping = gp.mapping === 'standard' ? 'standard' : 'generic';
    const id = cleanName(gp.id);
    if (!lastConnected || id !== activeId || mapping !== activeMapping) {
      activeId = id;
      activeMapping = mapping;
      lastConnected = true;
      onConnect?.({ connected: true, id: activeId, mapping: activeMapping });
    }

    const axes = gp.axes || [];
    const btns = gp.buttons || [];

    // Left stick: axes[0], axes[1]
    const moveX = applyDeadzone(readAxis(axes, 0), STICK_DEADZONE);
    const moveY = -applyDeadzone(readAxis(axes, 1), STICK_DEADZONE); // Up = +1 forward

    // Right stick: standard uses axes[2]/axes[3]; generic USB/PS2 adapters often use axes[2]/axes[3] or axes[2]/axes[5]
    let rawLookX = readAxis(axes, 2);
    let rawLookY = readAxis(axes, 3);
    if (mapping !== 'standard' && axes.length >= 6) {
      const altY = readAxis(axes, 5);
      // On many DirectInput PS2 USB adapters, axes[3] is unused (0 or -1) while axes[5] is Right-Stick Y
      if (Math.abs(altY) > STICK_DEADZONE && Math.abs(rawLookY) <= STICK_DEADZONE) {
        rawLookY = altY;
      }
    }
    const lookX = applyDeadzone(rawLookX, STICK_DEADZONE);
    const lookY = applyDeadzone(rawLookY, STICK_DEADZONE);

    // Buttons: Standard & Generic DirectInput/PS2 fallback
    let aim = false;
    let fireHeld = false;
    let interactNow = false;
    let dodgeNow = false;
    let reloadNow = false;
    let nextWeaponNow = false;
    let flashlightNow = false;
    let sprint = false;
    let mapNow = false;
    let pauseNow = false;
    let dpadUpNow = false;
    let dpadDownNow = false;
    let dpadLeftNow = false;
    let dpadRightNow = false;

    if (mapping === 'standard') {
      aim = readBtnValue(btns, 6) > TRIGGER_DEADZONE || readBtnPressed(btns, 6, TRIGGER_DEADZONE);
      fireHeld = readBtnValue(btns, 7) > TRIGGER_DEADZONE || readBtnPressed(btns, 7, TRIGGER_DEADZONE);
      interactNow = readBtnPressed(btns, 0);
      dodgeNow = readBtnPressed(btns, 1);
      reloadNow = readBtnPressed(btns, 2);
      nextWeaponNow = readBtnPressed(btns, 3);
      flashlightNow = readBtnPressed(btns, 4);
      sprint = readBtnPressed(btns, 5) || readBtnPressed(btns, 10);
      mapNow = readBtnPressed(btns, 8);
      pauseNow = readBtnPressed(btns, 9);
      dpadUpNow = readBtnPressed(btns, 12);
      dpadDownNow = readBtnPressed(btns, 13);
      dpadLeftNow = readBtnPressed(btns, 14);
      dpadRightNow = readBtnPressed(btns, 15);
    } else {
      // Generic USB / PS2 DirectInput layout:
      // Face buttons 0..3 (often 2=Cross/A, 1=Circle/B, 3=Square/X, 0=Triangle/Y OR standard 0..3; support standard 0..3 safely)
      interactNow = readBtnPressed(btns, 0);
      dodgeNow = readBtnPressed(btns, 1);
      reloadNow = readBtnPressed(btns, 2);
      nextWeaponNow = readBtnPressed(btns, 3);
      flashlightNow = readBtnPressed(btns, 4);
      sprint = readBtnPressed(btns, 5) || readBtnPressed(btns, 10);
      aim = readBtnValue(btns, 6) > TRIGGER_DEADZONE || readBtnPressed(btns, 6, TRIGGER_DEADZONE);
      fireHeld = readBtnValue(btns, 7) > TRIGGER_DEADZONE || readBtnPressed(btns, 7, TRIGGER_DEADZONE);
      mapNow = readBtnPressed(btns, 8);
      pauseNow = readBtnPressed(btns, 9);

      // D-pad buttons if present, otherwise check common POV hat axis (axes[9] on Windows DirectInput)
      if (btns.length >= 16) {
        dpadUpNow = readBtnPressed(btns, 12);
        dpadDownNow = readBtnPressed(btns, 13);
        dpadLeftNow = readBtnPressed(btns, 14);
        dpadRightNow = readBtnPressed(btns, 15);
      } else if (axes.length >= 10) {
        const hat = readAxis(axes, 9);
        // DirectInput POV hat encodes -1=Up, -0.43=Right, +0.14=Down, +0.71=Left, >1.1=centered
        if (hat <= 1.05 && hat >= -1.05) {
          dpadUpNow = hat < -0.75 || hat > 0.9;
          dpadRightNow = hat > -0.65 && hat < -0.15;
          dpadDownNow = hat > -0.1 && hat < 0.4;
          dpadLeftNow = hat > 0.45 && hat < 0.9;
        }
      }
    }

    const fireJustPressed = fireHeld && !prev.fire;
    const interact = interactNow && !prev.interact;
    const dodge = dodgeNow && !prev.dodge;
    const reload = reloadNow && !prev.reload;
    const nextWeapon = nextWeaponNow && !prev.nextWeapon;
    const flashlight = flashlightNow && !prev.flashlight;
    const map = mapNow && !prev.map;
    const pause = pauseNow && !prev.pause;
    const dpadUp = dpadUpNow && !prev.dpadUp;
    const dpadDown = dpadDownNow && !prev.dpadDown;
    const dpadLeft = dpadLeftNow && !prev.dpadLeft;
    const dpadRight = dpadRightNow && !prev.dpadRight;

    prev.fire = fireHeld;
    prev.interact = interactNow;
    prev.dodge = dodgeNow;
    prev.reload = reloadNow;
    prev.nextWeapon = nextWeaponNow;
    prev.flashlight = flashlightNow;
    prev.map = mapNow;
    prev.pause = pauseNow;
    prev.dpadUp = dpadUpNow;
    prev.dpadDown = dpadDownNow;
    prev.dpadLeft = dpadLeftNow;
    prev.dpadRight = dpadRightNow;

    // Menu navigation direction (D-pad or Left stick with repeat cooldown)
    let rawNav = null;
    if (dpadUpNow || moveY > 0.55) rawNav = 'up';
    else if (dpadDownNow || moveY < -0.55) rawNav = 'down';
    else if (dpadLeftNow || moveX < -0.55) rawNav = 'left';
    else if (dpadRightNow || moveX > 0.55) rawNav = 'right';

    let menuNav = null;
    if (rawNav) {
      if (rawNav !== lastMenuDir) {
        menuNav = rawNav;
        lastMenuDir = rawNav;
        menuRepeatTimer = MENU_REPEAT_SEC * 1.35;
      } else {
        menuRepeatTimer -= dt;
        if (menuRepeatTimer <= 0) {
          menuNav = rawNav;
          menuRepeatTimer = MENU_REPEAT_SEC;
        }
      }
    } else {
      lastMenuDir = null;
      menuRepeatTimer = 0;
    }

    return {
      connected: true,
      id: activeId,
      mapping: activeMapping,
      moveX,
      moveY,
      lookX,
      lookY,
      aim,
      fireHeld,
      fireJustPressed,
      sprint,
      interact,
      dodge,
      reload,
      nextWeapon,
      flashlight,
      map,
      pause,
      dpadUp,
      dpadDown,
      dpadLeft,
      dpadRight,
      menuNav,
    };
  }

  return {
    poll,
    getInfo,
  };
}

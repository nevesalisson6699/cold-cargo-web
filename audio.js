// Procedural Web Audio API manager with persisted volume settings

const AUDIO_STORAGE_KEY = 'cold_cargo_audio_v1';

const DEFAULT_AUDIO_SETTINGS = {
  master: 0.8,
  sfx: 0.85,
  ambient: 0.65,
  muted: false,
};

function loadAudioSettings() {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      master: Number.isFinite(parsed.master) ? Math.min(1, Math.max(0, parsed.master)) : DEFAULT_AUDIO_SETTINGS.master,
      sfx: Number.isFinite(parsed.sfx) ? Math.min(1, Math.max(0, parsed.sfx)) : DEFAULT_AUDIO_SETTINGS.sfx,
      ambient: Number.isFinite(parsed.ambient) ? Math.min(1, Math.max(0, parsed.ambient)) : DEFAULT_AUDIO_SETTINGS.ambient,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export class AudioEngine {
  constructor() {
    this.settings = loadAudioSettings();
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.rainFilter = null;
    this.rainLevel = null;
    this.generatorHum = null;
    this.generatorGain = null;
    this.rainStarted = false;
    this.isIndoors = false;
    this.generatorOn = false;
  }

  saveSettings() {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
  }

  setSettings(patch) {
    Object.assign(this.settings, patch);
    this.saveSettings();
    this.applyGainNodes();
  }

  getSettings() {
    return { ...this.settings };
  }

  applyGainNodes() {
    try {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const master = this.settings.muted ? 0 : this.settings.master;
      this.masterGain.gain.setTargetAtTime(master, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, 0.04);
      this.ambientGain.gain.setTargetAtTime(this.settings.ambient, now, 0.04);
    } catch {
      // Ignore audio errors
    }
  }

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.ambientGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.ambientGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyGainNodes();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.rainStarted) {
        this.startAmbientRain();
      }
      return true;
    } catch {
      return false;
    }
  }

  startAmbientRain() {
    try {
      if (!this.ctx || this.rainStarted) return;
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.6;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      this.rainFilter = this.ctx.createBiquadFilter();
      this.rainFilter.type = 'lowpass';
      this.rainFilter.frequency.setValueAtTime(this.isIndoors ? 360 : 2200, this.ctx.currentTime);
      this.rainFilter.Q.setValueAtTime(0.6, this.ctx.currentTime);

      this.rainLevel = this.ctx.createGain();
      this.rainLevel.gain.setValueAtTime(this.isIndoors ? 0.05 : 0.14, this.ctx.currentTime);

      src.connect(this.rainFilter);
      this.rainFilter.connect(this.rainLevel);
      this.rainLevel.connect(this.ambientGain);
      src.start();
      this.rainStarted = true;
    } catch {
      // Ignore ambient failures
    }
  }

  updateEnvironment(isIndoors, generatorOn = false, envZone = null) {
    this.isIndoors = isIndoors;
    this.generatorOn = generatorOn;
    this.envZone = envZone;
    try {
      if (!this.ctx || !this.rainFilter || !this.rainLevel) return;
      const now = this.ctx.currentTime;
      this.rainFilter.frequency.setTargetAtTime(isIndoors ? 360 : 2200, now, 0.2);
      this.rainLevel.gain.setTargetAtTime(isIndoors ? 0.05 : 0.14, now, 0.2);

      if (generatorOn && !this.generatorHum) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(56, now);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(140, now);
        g.gain.setValueAtTime(0.0, now);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.ambientGain);
        osc.start();
        this.generatorHum = osc;
        this.generatorGain = g;
      }
      if (this.generatorGain) {
        this.generatorGain.gain.setTargetAtTime(isIndoors ? 0.065 : 0.015, now, 0.35);
      }
      // Subtle industrial ship hull drone when indoors (even before generator turns on)
      if (!this.hullDrone) {
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(42, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(110, now);
        g.gain.setValueAtTime(0.0, now);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.ambientGain);
        osc.start();
        this.hullDrone = osc;
        this.hullDroneGain = g;
      }
      if (this.hullDroneGain) {
        this.hullDroneGain.gain.setTargetAtTime(isIndoors ? 0.045 : 0.008, now, 0.35);
      }
      // Low turbine hum inside Casa de Máquinas (lazy init)
      if (envZone === 'machinery' && !this.turbineOsc) {
        const osc = this.ctx.createOscillator();
        const sub = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        const modGain = this.ctx.createGain();
        const lfo = this.ctx.createOscillator();
        const lfoAmp = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(68, now);
        sub.type = 'sine';
        sub.frequency.setValueAtTime(34, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(175, now);
        lp.Q.setValueAtTime(1.1, now);

        modGain.gain.setValueAtTime(0.85, now);
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(2.4, now);
        lfoAmp.gain.setValueAtTime(0.15, now);

        g.gain.setValueAtTime(0.0, now);

        osc.connect(lp);
        sub.connect(lp);
        lp.connect(modGain);
        lfo.connect(lfoAmp);
        lfoAmp.connect(modGain.gain);
        modGain.connect(g);
        g.connect(this.ambientGain);

        osc.start();
        sub.start();
        lfo.start();
        this.turbineOsc = osc;
        this.turbineSub = sub;
        this.turbineLfo = lfo;
        this.turbineGain = g;
      }
      if (this.turbineGain) {
        this.turbineGain.gain.setTargetAtTime(envZone === 'machinery' ? 0.085 : 0.0, now, 0.35);
      }
    } catch {
      // Ignore
    }
  }

  playFootstep(isIndoors, running = false, sector = 'A') {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const vol = running ? 0.088 : 0.055;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      if (sector === 'D') {
        // Cargo Hold: hollow resonant metal grating
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(210 + Math.random() * 28, now);
        osc.frequency.exponentialRampToValueAtTime(76, now + 0.09);
        gain.gain.setValueAtTime(vol * 1.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      } else if (sector === 'C') {
        // Engine Room: heavier dull industrial thud
        osc.type = 'sine';
        osc.frequency.setValueAtTime(92 + Math.random() * 14, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.095);
        gain.gain.setValueAtTime(vol * 1.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      } else if (isIndoors) {
        // Corridor / Bridge: crisper dry interior step
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165 + Math.random() * 24, now);
        osc.frequency.exponentialRampToValueAtTime(64, now + 0.07);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      } else {
        // Wet outer deck: hollow steel + water tap
        osc.type = 'sine';
        osc.frequency.setValueAtTime(112 + Math.random() * 20, now);
        osc.frequency.exponentialRampToValueAtTime(44, now + 0.065);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      }
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch {
      // Ignore
    }
  }

  // Distance-attenuated & stereo-panned enemy footstep for proximity awareness
  playEnemyStep(enemyType = 'mutant', dist = 10, pan = 0) {
    try {
      if (!this.ctx || this.ctx.state !== 'running' || dist > 18) return;
      if (!this._ready('estep', enemyType === 'parasite' ? 280 : 420)) return;
      const vol = this._distGain(dist) * (enemyType === 'parasite' ? 0.045 : 0.08);
      if (vol <= 0.006) return;
      this._thump({
        f0: enemyType === 'parasite' ? 240 : 78,
        f1: enemyType === 'parasite' ? 110 : 32,
        dur: enemyType === 'parasite' ? 0.045 : 0.09,
        gain: vol,
        type: enemyType === 'parasite' ? 'triangle' : 'sine',
        bus: this._panBus(pan),
      });
    } catch {
      // Ignore
    }
  }

  // Subtle heartbeat pulse when player HP is low (< 30)
  updateTension(dt, hp, active) {
    try {
      if (!active || !this.ctx || this.ctx.state !== 'running' || hp <= 0 || hp >= 30) {
        this._hbTimer = 0.25;
        return;
      }
      this._hbTimer = (this._hbTimer ?? 0.25) - dt;
      if (this._hbTimer <= 0) {
        const urgency = Math.max(0, Math.min(1, (30 - hp) / 30));
        const vol = 0.09 + urgency * 0.09;
        const now = this.ctx.currentTime;
        this._hbTimer = 0.95 - urgency * 0.35;
        // Double thump: lub-dub
        for (const [offset, f0, gainScale] of [[0, 62, 1.0], [0.18, 52, 0.72]]) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f0, now + offset);
          osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);
          g.gain.setValueAtTime(vol * gainScale, now + offset);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.15);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.16);
        }
      }
    } catch {
      // Ignore
    }
  }

  stopTension() {
    this._hbTimer = 0.25;
    this._breathTimer = 0.5;
    this._musicPulseTimer = 0.8;
    try {
      if (this._musicGain && this.ctx) {
        this._musicGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.12);
      }
      if (this._heliGain && this.ctx) {
        this._heliGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.12);
      }
      if (this.turbineGain && this.ctx) {
        this.turbineGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.12);
      }
    } catch {
      // Ignore
    }
  }

  playSteamHiss() {
    try {
      if (!this.ctx || this.ctx.state !== 'running' || !this._ready('steam', 600)) return;
      this._noiseBurst({ dur: 0.38, freq: 2100, q: 1.4, gain: 0.24, type: 'bandpass', bus: this.sfxGain });
    } catch {
      // Ignore
    }
  }

  playDodge() {
    try {
      if (!this.ensure()) return;
      this._noiseBurst({ dur: 0.2, freq: 920, q: 0.9, gain: 0.2, type: 'bandpass' });
      this._thump({ f0: 145, f1: 60, dur: 0.14, gain: 0.16, type: 'sine' });
    } catch {
      // Ignore
    }
  }

  // Soft panting when stamina or HP is low
  updateBreathing(dt, stamina, hp, active) {
    try {
      if (!active || !this.ctx || this.ctx.state !== 'running' || (stamina >= 48 && hp >= 40)) {
        this._breathTimer = 0.5;
        return;
      }
      this._breathTimer = (this._breathTimer ?? 0.5) - dt;
      if (this._breathTimer <= 0) {
        const fatigue = Math.max(
          stamina < 48 ? (48 - stamina) / 48 : 0,
          hp < 40 ? (40 - hp) / 40 : 0
        );
        this._breathTimer = 1.5 - fatigue * 0.65;
        this._noiseBurst({ dur: 0.26, freq: 640 + fatigue * 320, q: 2.2, gain: 0.025 + fatigue * 0.04, type: 'bandpass' });
      }
    } catch {
      // Ignore
    }
  }

  // Occasional eerie distant metallic bangs / muffled echoes
  updateDistantEvents(dt, active) {
    try {
      if (!active || !this.ctx || this.ctx.state !== 'running') return;
      this._distantTimer = (this._distantTimer ?? 14 + Math.random() * 14) - dt;
      if (this._distantTimer <= 0) {
        this._distantTimer = 16 + Math.random() * 18;
        const pan = Math.random() * 2 - 1;
        const bus = this._panBus(pan);
        this._thump({ f0: 88 + Math.random() * 60, f1: 36, dur: 0.45, gain: 0.075, type: 'triangle', bus });
        this._noiseBurst({ dur: 0.35, freq: 480 + Math.random() * 380, q: 3.5, gain: 0.032, type: 'bandpass', bus });
      }
    } catch {
      // Ignore
    }
  }

  // Discrete continuous procedural tension music (accelerates in chase / Boss fight)
  updateTensionMusic(dt, threatLevel = 0, active = false) {
    try {
      if (!active || !this.ctx || this.ctx.state !== 'running') {
        if (this._musicGain && this.ctx) {
          this._musicGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.2);
        }
        return;
      }
      const now = this.ctx.currentTime;
      if (!this._musicDrone) {
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc1.type = 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(46.25, now); // low F#
        osc2.frequency.setValueAtTime(65.41, now); // dissonant minor third/tritone drift
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(160, now);
        g.gain.setValueAtTime(0.0, now);
        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(g);
        g.connect(this.ambientGain);
        osc1.start();
        osc2.start();
        this._musicDrone = osc1;
        this._musicDrone2 = osc2;
        this._musicFilter = lp;
        this._musicGain = g;
      }
      const lvl = Math.max(0, Math.min(1, threatLevel));
      this._musicGain.gain.setTargetAtTime(0.025 + lvl * 0.055, now, 0.4);
      this._musicFilter.frequency.setTargetAtTime(135 + lvl * 210, now, 0.35);

      if (lvl > 0.25) {
        this._musicPulseTimer = (this._musicPulseTimer ?? 0.6) - dt;
        if (this._musicPulseTimer <= 0) {
          this._musicPulseTimer = Math.max(0.36, 1.05 - lvl * 0.55);
          this._thump({ f0: 74, f1: 36, dur: 0.16, gain: 0.04 + lvl * 0.055, type: 'sine', bus: this.ambientGain });
        }
      }
    } catch {
      // Ignore
    }
  }

  // Growing helicopter rotor thump-thump as rescue chopper approaches bow arena
  updateHelicopterSound(dt, active, proximity = 0) {
    try {
      if (!active || !this.ctx || this.ctx.state !== 'running' || proximity <= 0.01) return;
      this._heliTimer = (this._heliTimer ?? 0.18) - dt;
      if (this._heliTimer <= 0) {
        this._heliTimer = 0.175;
        const p = Math.max(0, Math.min(1, proximity));
        this._thump({ f0: 76, f1: 34, dur: 0.11, gain: 0.03 + p * 0.18, type: 'triangle', bus: this.ambientGain });
        this._noiseBurst({ dur: 0.09, freq: 240 + p * 260, q: 1.4, gain: 0.02 + p * 0.075, type: 'lowpass', bus: this.ambientGain });
      }
    } catch {
      // Ignore
    }
  }

  playGunshot() {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;

      const bufLen = Math.floor(this.ctx.sampleRate * 0.09);
      const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.22));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, now);
      filter.Q.setValueAtTime(0.75, now);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(now);

      const osc = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(46, now + 0.08);
      oGain.gain.setValueAtTime(0.24, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(oGain);
      oGain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch {
      // Ignore
    }
  }

  playHit(zone) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      if (zone === 'head') {
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(1180, now);
        osc1.frequency.exponentialRampToValueAtTime(920, now + 0.14);
        osc2.frequency.setValueAtTime(1780, now);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc1.connect(g);
        osc2.connect(g);
        g.connect(this.sfxGain);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.17);
        osc2.stop(now + 0.17);
      } else {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(255, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.065);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.075);
      }
    } catch {
      // Ignore
    }
  }

  playHeadCrush() {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.16);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.24));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(700, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);

      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.17);
      og.gain.setValueAtTime(0.3, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(og);
      og.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {
      // Ignore
    }
  }

  playReloadClick(finished = false) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const seq = finished
        ? [[0, 480, 740, 0.04], [0.06, 620, 880, 0.045]]
        : [[0, 320, 170, 0.045], [0.36, 260, 420, 0.04], [0.68, 500, 780, 0.05]];
      for (const [offset, f0, f1, dur] of seq) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f0, now + offset);
        osc.frequency.exponentialRampToValueAtTime(f1, now + offset + dur);
        g.gain.setValueAtTime(0.052, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur + 0.01);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.015);
      }
    } catch {
      // Ignore
    }
  }

  playFlashlightClick(on) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(on ? 920 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(on ? 1280 : 380, now + 0.026);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.035);
    } catch {
      // Ignore
    }
  }

  playPickup() {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.setValueAtTime(740, now + 0.05);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.14);
    } catch {
      // Ignore
    }
  }

  playPlayerDamage() {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {
      // Ignore
    }
  }

  playDoor(unlocked = true) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = unlocked ? 'triangle' : 'sawtooth';
      if (unlocked) {
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.28);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.32);
      } else {
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.setValueAtTime(165, now + 0.06);
        g.gain.setValueAtTime(0.1, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.14);
      }
    } catch {
      // Ignore
    }
  }

  playGeneratorStart() {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(48, now);
      osc.frequency.exponentialRampToValueAtTime(168, now + 0.9);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.15);
    } catch {
      // Ignore
    }
  }

  playAlarm() {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.28;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(660, t);
        osc.frequency.linearRampToValueAtTime(880, t + 0.18);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.24);
      }
    } catch {
      // Ignore
    }
  }

  // ---------------------------------------------------------------------
  // Fase 8: armas e monstros (procedural, tudo em try/catch)
  // ---------------------------------------------------------------------
  _ready(kind, ms) {
    const now = performance.now();
    this._lastSfx = this._lastSfx || {};
    if (now - (this._lastSfx[kind] || 0) < ms) return false;
    this._lastSfx[kind] = now;
    return true;
  }

  _distGain(dist) {
    if (!Number.isFinite(dist)) return 1;
    return Math.max(0.12, Math.min(1, 1.15 - dist / 22));
  }

  // Procedural ConvolverNode reverb bus for realistic metallic ship acoustics
  _initReverb(durationSec, decay) {
    const len = Math.max(64, Math.floor(this.ctx.sampleRate * durationSec));
    const ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = ir;
    const input = this.ctx.createGain();
    const wet = this.ctx.createGain();
    wet.gain.value = durationSec > 0.4 ? 0.34 : 0.14;
    input.connect(this.sfxGain);
    input.connect(conv);
    conv.connect(wet);
    wet.connect(this.sfxGain);
    return input;
  }

  _echoBus(indoors) {
    if (indoors) {
      if (!this._indoorBus) this._indoorBus = this._initReverb(0.55, 2.8);
      return this._indoorBus;
    }
    if (!this._outdoorBus) this._outdoorBus = this._initReverb(0.24, 3.6);
    return this._outdoorBus;
  }

  _panBus(pan = 0) {
    if (!pan || !this.ctx.createStereoPanner) return this.sfxGain;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.sfxGain);
    return panner;
  }

  _noiseBurst({ dur, freq, q = 0.8, gain, type = 'bandpass', bus }) {
    const now = this.ctx.currentTime;
    const len = Math.max(8, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, now);
    f.Q.setValueAtTime(q, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus || this.sfxGain);
    src.start(now);
  }

  _thump({ f0, f1, dur, gain, type = 'triangle', bus }) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(bus || this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playWeaponShot(weapon = 'pistol', isIndoors = false) {
    try {
      if (!this.ensure()) return;
      const bus = this._echoBus(isIndoors);
      const tone = isIndoors ? 1.12 : 0.92;
      const jitter = 0.94 + Math.random() * 0.12;
      if (weapon === 'knife') {
        this.playKnifeSlash(false);
      } else if (weapon === 'bat') {
        this.playBatSwing(false);
      } else if (weapon === 'rifle') {
        // Heavy automatic rifle: sharper crack + deeper body than SMG
        this._noiseBurst({ dur: 0.07, freq: 1650 * tone * jitter, q: 0.9, gain: 0.26 + Math.random() * 0.05, bus });
        this._thump({ f0: 195 * jitter, f1: 52, dur: 0.075, gain: 0.24 + Math.random() * 0.04, bus });
      } else if (weapon === 'shotgun') {
        // Layered shotgun: sub-bass punch + wide blast + tail + pump-action rack
        this._noiseBurst({ dur: 0.34, freq: 620 * tone, q: 0.45, gain: 0.56, bus });
        this._noiseBurst({ dur: 0.13, freq: 1850 * tone, q: 0.7, gain: 0.32, bus });
        this._thump({ f0: 128, f1: 26, dur: 0.34, gain: 0.58, type: 'sine', bus });
        const now = this.ctx.currentTime;
        for (const [offset, f0, f1] of [[0.34, 420, 260], [0.46, 340, 560]]) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f0, now + offset);
          osc.frequency.exponentialRampToValueAtTime(f1, now + offset + 0.055);
          g.gain.setValueAtTime(0.06, now + offset);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.065);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.07);
        }
      } else if (weapon === 'smg') {
        // Rapid burst with subtle random pitch & volume variation
        this._noiseBurst({ dur: 0.052, freq: 1520 * tone * jitter, q: 0.95, gain: 0.18 + Math.random() * 0.04, bus });
        this._thump({ f0: 180 * jitter, f1: 68, dur: 0.048, gain: 0.15 + Math.random() * 0.03, bus });
      } else {
        // Pistol: crisp transient + short low body + subtle slide click
        this._noiseBurst({ dur: 0.085, freq: 1950 * tone * jitter, q: 1.15, gain: 0.31, bus });
        this._thump({ f0: 235 * jitter, f1: 58, dur: 0.075, gain: 0.23, bus });
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(980, now + 0.065);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
        g.gain.setValueAtTime(0.028, now + 0.065);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + 0.065);
        osc.stop(now + 0.1);
      }
    } catch {
      // Ignore
    }
  }

  playKnifeSlash(hit = false) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      // corte: ruído filtrado com sweep agudo -> grave
      this._noiseBurst({ dur: hit ? 0.1 : 0.14, freq: hit ? 2600 : 4200, q: 1.4, gain: hit ? 0.26 : 0.16, type: 'highpass' });
      if (hit) {
        this._thump({ f0: 190, f1: 70, dur: 0.1, gain: 0.3 });
      } else {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1500, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.12);
        g.gain.setValueAtTime(0.05, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.14);
      }
    } catch {
      // Ignore
    }
  }

  playBatSwing(hit = false) {
    try {
      if (!this.ensure()) return;
      this._noiseBurst({ dur: hit ? 0.09 : 0.16, freq: hit ? 900 : 1500, q: 1.2, gain: hit ? 0.22 : 0.12, type: 'lowpass' });
      this._thump({ f0: hit ? 160 : 110, f1: 55, dur: hit ? 0.12 : 0.09, gain: hit ? 0.32 : 0.1 });
    } catch {
      // Ignore
    }
  }

  playDryFire() {
    try {
      if (!this.ensure() || !this._ready('dry', 200)) return;
      this._noiseBurst({ dur: 0.025, freq: 3200, q: 2, gain: 0.12 });
    } catch {
      // Ignore
    }
  }

  // Monstros: kind = 'growl' | 'alert' | 'attack' | 'step'; stereo-panned & distance attenuated
  playEnemySound(kind, enemyType = 'mutant', dist = 8, pan = 0) {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const vol = this._distGain(dist);
      const bus = this._panBus(pan);
      const now = this.ctx.currentTime;
      if (kind === 'growl') {
        if (!this._ready('growl', 3500) || dist > 20) return;
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoG = this.ctx.createGain();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        const base = enemyType === 'parasite' ? 140 : 62;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 0.7, now + 0.9);
        lfo.frequency.value = 17;
        lfoG.gain.value = base * 0.18;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.13 * vol, now + 0.2);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        osc.connect(lp);
        lp.connect(g);
        g.connect(bus);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 1);
        lfo.stop(now + 1);
      } else if (kind === 'alert') {
        if (!this._ready('alert', 1800)) return;
        // grito rouco ao avistar o jogador
        const osc = this.ctx.createOscillator();
        const bp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.7);
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        bp.Q.value = 1.2;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.2 * vol, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
        osc.connect(bp);
        bp.connect(g);
        g.connect(bus);
        osc.start(now);
        osc.stop(now + 0.8);
        this._noiseBurst({ dur: 0.3, freq: 1200, q: 0.6, gain: 0.08 * vol, bus });
      } else if (kind === 'step') {
        this.playEnemyStep(enemyType, dist, pan);
      } else if (kind === 'attack') {
        if (!this._ready('eattack', 350)) return;
        // impacto pesado
        this._thump({ f0: 120, f1: 38, dur: 0.22, gain: 0.34 * vol, type: 'sawtooth', bus });
        this._noiseBurst({ dur: 0.14, freq: 520, q: 0.7, gain: 0.22 * vol, bus });
        if (enemyType === 'parasite') this.playParasiteScreech();
      }
    } catch {
      // Ignore
    }
  }

  // Guincho agudo do parasita rápido (com cooldown)
  playParasiteScreech() {
    try {
      if (!this.ctx || this.ctx.state !== 'running' || !this._ready('screech', 1400)) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'square';
      osc.frequency.setValueAtTime(1100, now);
      osc.frequency.exponentialRampToValueAtTime(2300, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(1500, now + 0.24);
      osc2.frequency.setValueAtTime(1650, now);
      osc2.frequency.exponentialRampToValueAtTime(3100, now + 0.1);
      osc2.frequency.exponentialRampToValueAtTime(2000, now + 0.24);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      osc2.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.3);
      osc2.stop(now + 0.3);
    } catch {
      // Ignore
    }
  }

  playParasiteHiss() {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(1420, now + 0.09);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch {
      // Ignore
    }
  }

  playThunder() {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const dur = 1.6;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(280, now);
      lp.frequency.exponentialRampToValueAtTime(70, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.ambientGain);
      src.start(now);
    } catch {
      // Ignore
    }
  }

  playRadioStatic(duration = 0.7) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const dur = Math.max(0.15, Math.min(2.5, duration));
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.42;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.Q.setValueAtTime(2.4, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.04);
      g.gain.setValueAtTime(0.08, now + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
    } catch {
      // Ignore
    }
  }

  // Walkie-talkie transmission beep / squelch click for solitary radio intro
  playRadioSquelch(opening = true) {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(opening ? 1320 : 880, now);
      osc.frequency.exponentialRampToValueAtTime(opening ? 1680 : 420, now + 0.06);
      g.gain.setValueAtTime(0.045, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.08);
      this.playRadioStatic(opening ? 0.35 : 0.18);
    } catch {
      // Ignore
    }
  }

  playSystemBeep() {
    try {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;
      const freqs = [980, 740];
      for (let i = 0; i < freqs.length; i++) {
        const t = now + i * 0.14;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freqs[i], t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.065, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.11);
      }
    } catch {
      // Ignore
    }
  }
}

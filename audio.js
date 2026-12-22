// Procedural Web Audio API manager with persisted volume settings

const AUDIO_STORAGE_KEY = 'cold_cargo_audio_v1';

const SAMPLE_PATHS = {
  pistol: './assets/audio/weapons/pistol.mp3?v=30',
  shotgun: './assets/audio/weapons/shotgun.mp3?v=30',
  smg: './assets/audio/weapons/smg.mp3?v=30',
  rifle: './assets/audio/weapons/rifle.mp3?v=30',
  reload: './assets/audio/weapons/reload.mp3?v=30',
  empty: './assets/audio/weapons/empty.mp3?v=30',
  knife: './assets/audio/weapons/knife.mp3?v=30',
  bat: './assets/audio/weapons/bat.mp3?v=30',
  zombie_attack: './assets/audio/sfx/zombie_attack.mp3?v=30',
  zombie_hurt: './assets/audio/sfx/zombie_hurt.mp3?v=30',
  zombie_death: './assets/audio/sfx/zombie_death.mp3?v=30',
  zombie_growl: './assets/audio/sfx/zombie_growl.mp3?v=30',
  zombie_scream: './assets/audio/sfx/zombie_scream.mp3?v=30',
  zombie_crawler: './assets/audio/sfx/zombie_crawler.mp3?v=30',
  bullet_hit: './assets/audio/sfx/bullet_hit.mp3?v=30',
  flashlight_click: './assets/audio/sfx/flashlight_click.mp3?v=30',
  ammo_pickup: './assets/audio/sfx/ammo_pickup.mp3?v=30',
};

const DEFAULT_AUDIO_SETTINGS = {
  master: 0.8,
  sfx: 0.85,
  music: 0.7,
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
      music: Number.isFinite(parsed.music) ? Math.min(1, Math.max(0, parsed.music)) : DEFAULT_AUDIO_SETTINGS.music,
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
    this.musicGain = null;
    this.ambientGain = null;
    this.radioDuckGain = null;
    this.rainFilter = null;
    this.rainLevel = null;
    this.generatorHum = null;
    this.generatorGain = null;
    this.rainStarted = false;
    this.isIndoors = false;
    this.generatorOn = false;
    this.buffers = new Map();
    this.radioBuffers = new Map();
    this.radioManifest = null;
    this._radioManifestPromise = null;
    this.samplesPreloaded = false;
    this._radioChainIn = null;
    this._activeRadioSource = null;
    this._activeRadioStatic = null;
    this._radioDucking = false;
    this._menuAmbienceActive = false;
    this._musicActive = false;
  }

  getDebugState() {
    return {
      state: this.ctx?.state || 'none',
      menuAmbienceActive: this._menuAmbienceActive,
      musicActive: this._musicActive,
      radioDucking: this._radioDucking,
      musicVol: this.settings.music,
    };
  }

  getLoadedSampleCount() {
    return this.buffers.size;
  }

  getRadioVoiceCount() {
    return this.radioManifest?.voices ? Object.keys(this.radioManifest.voices).length : 0;
  }

  preloadSamples() {
    if (this.samplesPreloaded || !this.ctx) return;
    this.samplesPreloaded = true;
    const entries = Object.entries(SAMPLE_PATHS);
    for (const [key, url] of entries) {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) this.buffers.set(key, decoded);
        })
        .catch(() => {
          // Silent fallback to procedural Web Audio
        });
    }
    this._radioManifestPromise = fetch('./assets/audio/radio/manifest.json?v=30')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        this.radioManifest = data && typeof data === 'object' ? data : { voices: {} };
        return this.radioManifest;
      })
      .catch(() => {
        this.radioManifest = { voices: {} };
        return this.radioManifest;
      });
  }

  playSample(key, { gain = 0.65, bus = null, jitter = 0.04, rate = 1.0 } = {}) {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return false;
      const buf = this.buffers.get(key);
      if (!buf) return false;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const pitchVar = jitter > 0 ? 1 + (Math.random() * 2 - 1) * jitter : 1;
      src.playbackRate.value = Math.max(0.5, rate * pitchVar);
      const g = this.ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(bus || this.sfxGain);
      src.start(this.ctx.currentTime);
      return true;
    } catch {
      return false;
    }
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
      this.musicGain?.gain.setTargetAtTime(this.settings.music ?? 0.7, now, 0.04);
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
        this.musicGain = this.ctx.createGain();
        this.ambientGain = this.ctx.createGain();
        this.radioDuckGain = this.ctx.createGain();
        this.radioDuckGain.gain.value = 1.0;

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.radioDuckGain);
        this.ambientGain.connect(this.radioDuckGain);
        this.radioDuckGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyGainNodes();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.rainStarted) {
        this.startAmbientRain();
      }
      if (!this.samplesPreloaded) {
        this.preloadSamples();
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

  playFootstep(isIndoors, running = false, sector = 'A', envZone = null) {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const vol = running ? 0.088 : 0.055;

      if (envZone === 'flooded') {
        // Flooded quarters: heavier deeper step + audible water splash
        this._thump({ f0: 78 + Math.random() * 14, f1: 30, dur: 0.13, gain: vol * 1.45, type: 'sine', bus: this.sfxGain });
        this._noiseBurst({ dur: 0.14, freq: running ? 950 : 720, q: 1.2, gain: vol * 1.35, type: 'bandpass', bus: this.sfxGain });
        return;
      }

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
    this._musicActive = false;
    try {
      if (this._musicGain && this.ctx) {
        this._musicGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.14);
      }
      if (this._padGain && this.ctx) {
        this._padGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.18);
      }
      if (this._heliGain && this.ctx) {
        this._heliGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.12);
      }
      if (this.turbineGain && this.ctx) {
        this.turbineGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.12);
      }
      this.stopRadioDialogue();
    } catch {
      // Ignore
    }
  }

  _setRadioDuck(ducked) {
    this._radioDucking = Boolean(ducked);
    try {
      if (!this.ctx || !this.radioDuckGain) return;
      const now = this.ctx.currentTime;
      this.radioDuckGain.gain.setTargetAtTime(ducked ? 0.32 : 1.0, now, ducked ? 0.14 : 0.35);
    } catch {
      // Ignore
    }
  }

  playMenuHover() {
    try {
      if (!this.ctx || this.ctx.state !== 'running' || !this._ready('menu_hover', 65)) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(470, now + 0.018);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(0.028, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.02);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.024);
    } catch {
      // Ignore
    }
  }

  playMenuClick() {
    try {
      if (!this.ensure() || !this._ready('menu_click', 45)) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(410, now);
      osc.frequency.exponentialRampToValueAtTime(205, now + 0.042);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.048);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.052);
      this._noiseBurst({ dur: 0.014, freq: 1900, q: 2.2, gain: 0.025, type: 'bandpass', bus: this.sfxGain });
    } catch {
      // Ignore
    }
  }

  // Dark stormy ambience for the Start Menu (wind, hull waves, deep drone & creaks)
  updateMenuAmbience(dt, active = false) {
    this._menuAmbienceActive = Boolean(active);
    try {
      if (!active || !this.ctx || this.ctx.state !== 'running') {
        if (this._menuGain && this.ctx) {
          this._menuGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.35);
        }
        return;
      }
      const now = this.ctx.currentTime;
      if (!this._menuGain) {
        const mg = this.ctx.createGain();
        mg.gain.setValueAtTime(0.0, now);
        mg.connect(this.ambientGain);
        this._menuGain = mg;

        const nLen = this.ctx.sampleRate * 3;
        const nBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
        const nData = nBuf.getChannelData(0);
        for (let i = 0; i < nLen; i++) nData[i] = Math.random() * 2 - 1;

        // Distant arctic wind
        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = nBuf;
        windSrc.loop = true;
        const windBp = this.ctx.createBiquadFilter();
        windBp.type = 'bandpass';
        windBp.frequency.setValueAtTime(360, now);
        windBp.Q.setValueAtTime(2.6, now);
        const windLfo = this.ctx.createOscillator();
        const windLfoGain = this.ctx.createGain();
        windLfo.type = 'sine';
        windLfo.frequency.setValueAtTime(0.11, now);
        windLfoGain.gain.setValueAtTime(110, now);
        windLfo.connect(windLfoGain);
        windLfoGain.connect(windBp.frequency);
        const windOut = this.ctx.createGain();
        windOut.gain.setValueAtTime(0.085, now);
        windSrc.connect(windBp);
        windBp.connect(windOut);
        windOut.connect(mg);
        windSrc.start();
        windLfo.start();

        // Ocean waves slapping the steel hull
        const waveSrc = this.ctx.createBufferSource();
        waveSrc.buffer = nBuf;
        waveSrc.loop = true;
        const waveLp = this.ctx.createBiquadFilter();
        waveLp.type = 'lowpass';
        waveLp.frequency.setValueAtTime(220, now);
        const waveOut = this.ctx.createGain();
        waveOut.gain.setValueAtTime(0.075, now);
        const waveLfo = this.ctx.createOscillator();
        const waveLfoGain = this.ctx.createGain();
        waveLfo.type = 'sine';
        waveLfo.frequency.setValueAtTime(0.13, now);
        waveLfoGain.gain.setValueAtTime(0.035, now);
        waveLfo.connect(waveLfoGain);
        waveLfoGain.connect(waveOut.gain);
        waveSrc.connect(waveLp);
        waveLp.connect(waveOut);
        waveOut.connect(mg);
        waveSrc.start();
        waveLfo.start();

        // Low atmospheric hull drone (D1 + A1)
        const d1 = this.ctx.createOscillator();
        const d2 = this.ctx.createOscillator();
        const dLp = this.ctx.createBiquadFilter();
        const dOut = this.ctx.createGain();
        d1.type = 'sine';
        d2.type = 'triangle';
        d1.frequency.setValueAtTime(36.71, now);
        d2.frequency.setValueAtTime(55.0, now);
        dLp.type = 'lowpass';
        dLp.frequency.setValueAtTime(115, now);
        dOut.gain.setValueAtTime(0.05, now);
        d1.connect(dLp);
        d2.connect(dLp);
        dLp.connect(dOut);
        dOut.connect(mg);
        d1.start();
        d2.start();
      }
      this._menuGain.gain.setTargetAtTime(1.0, now, 0.55);
      this._menuCreakTimer = (this._menuCreakTimer ?? 6.5) - dt;
      if (this._menuCreakTimer <= 0) {
        this._menuCreakTimer = 6.5 + Math.random() * 5.0;
        this._thump({ f0: 58, f1: 28, dur: 0.72, gain: 0.055, type: 'triangle', bus: this._menuGain });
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

  // Distant resonant metallic hull creak / groan for tension micro-events
  playHullCreak() {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const bus = this._panBus(Math.random() * 1.4 - 0.7);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(190, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.095, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      lp.connect(g);
      g.connect(bus);
      for (const [f0, f1, type] of [[56, 34, 'sawtooth'], [84, 52, 'triangle']]) {
        const osc = this.ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f1, now + 1.3);
        osc.connect(lp);
        osc.start(now);
        osc.stop(now + 1.38);
      }
      this._noiseBurst({ dur: 0.65, freq: 320, q: 4.2, gain: 0.035, type: 'bandpass', bus });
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

  // Dynamic procedural survival-horror soundtrack (drones, minor pads/metallic strings & threat pulse)
  updateTensionMusic(dt, threatLevel = 0, active = false) {
    this._musicActive = Boolean(active);
    try {
      if (!active || !this.ctx || this.ctx.state !== 'running') {
        if (this._musicGain && this.ctx) {
          this._musicGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.22);
        }
        if (this._padGain && this.ctx) {
          this._padGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.25);
        }
        return;
      }
      const now = this.ctx.currentTime;
      const targetBus = this.musicGain || this.ambientGain;
      if (!this._musicDrone) {
        // Layer 1: Deep D-minor sub-drone
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc1.type = 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(36.71, now); // D1
        osc2.frequency.setValueAtTime(55.0, now); // A1
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(140, now);
        g.gain.setValueAtTime(0.0, now);
        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(g);
        g.connect(targetBus);
        osc1.start();
        osc2.start();
        this._musicDrone = osc1;
        this._musicDrone2 = osc2;
        this._musicFilter = lp;
        this._musicGain = g;

        // Layer 2: Tense minor / metallic string pad with chord progression
        const p1 = this.ctx.createOscillator();
        const p2 = this.ctx.createOscillator();
        const pFilter = this.ctx.createBiquadFilter();
        const pg = this.ctx.createGain();
        p1.type = 'sawtooth';
        p2.type = 'triangle';
        p1.frequency.setValueAtTime(146.83, now); // D3
        p2.frequency.setValueAtTime(174.61, now); // F3
        p2.detune.setValueAtTime(6, now);
        pFilter.type = 'lowpass';
        pFilter.frequency.setValueAtTime(480, now);
        pFilter.Q.setValueAtTime(2.4, now);
        pg.gain.setValueAtTime(0.0, now);
        p1.connect(pFilter);
        p2.connect(pFilter);
        pFilter.connect(pg);
        pg.connect(targetBus);
        p1.start();
        p2.start();
        this._padOsc1 = p1;
        this._padOsc2 = p2;
        this._padFilter = pFilter;
        this._padGain = pg;
        this._padChordIdx = 0;
        this._padTimer = 7.5;
      }

      const lvl = Math.max(0, Math.min(1, threatLevel));
      this._musicGain.gain.setTargetAtTime(0.045 + lvl * 0.065, now, 0.45);
      this._musicFilter.frequency.setTargetAtTime(125 + lvl * 255, now, 0.4);

      this._padTimer = (this._padTimer ?? 7.5) - dt;
      if (this._padTimer <= 0) {
        const calmChords = [
          [146.83, 174.61], // Dm
          [146.83, 220.0], // D5
          [130.81, 155.56], // Cm
          [116.54, 146.83], // Bb maj/m dark
        ];
        const tenseChords = [
          [146.83, 155.56], // minor 2nd tension
          [146.83, 207.65], // tritone
          [164.81, 174.61], // E/F dissonance
        ];
        const pool = lvl >= 0.35 ? tenseChords : calmChords;
        this._padChordIdx = ((this._padChordIdx || 0) + 1) % pool.length;
        const [f1, f2] = pool[this._padChordIdx];
        this._padOsc1.frequency.setTargetAtTime(f1, now, 1.4);
        this._padOsc2.frequency.setTargetAtTime(f2, now, 1.6);
        this._padTimer = lvl >= 0.35 ? 4.2 + Math.random() * 2.0 : 7.5 + Math.random() * 3.0;
      }
      const padTarget = lvl >= 0.35 ? 0.04 + lvl * 0.042 : 0.022 + lvl * 0.02;
      this._padGain.gain.setTargetAtTime(padTarget, now, 0.65);
      this._padFilter.frequency.setTargetAtTime(420 + lvl * 730, now, 0.5);

      // Layer 3: Slow sub-bass pulse when calm, accelerating heartbeat pulse during chase/boss
      if (lvl < 0.2) {
        this._musicPulseTimer = (this._musicPulseTimer ?? 3.8) - dt;
        if (this._musicPulseTimer <= 0) {
          this._musicPulseTimer = 3.8;
          this._thump({ f0: 58, f1: 30, dur: 0.28, gain: 0.032, type: 'sine', bus: targetBus });
        }
      } else {
        this._musicPulseTimer = (this._musicPulseTimer ?? 0.6) - dt;
        if (this._musicPulseTimer <= 0) {
          this._musicPulseTimer = Math.max(0.36, 0.96 - lvl * 0.56);
          this._thump({ f0: 74, f1: 34, dur: 0.16, gain: 0.05 + lvl * 0.075, type: 'sine', bus: targetBus });
          if (lvl > 0.55) {
            this._noiseBurst({ dur: 0.14, freq: 1100 + lvl * 500, q: 4.5, gain: 0.018 * lvl, type: 'bandpass', bus: targetBus });
          }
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
      const playedBody = this.playSample('bullet_hit', { gain: 0.46, jitter: 0.05 });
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
      } else if (!playedBody) {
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
      if (!finished && this.playSample('reload', { gain: 0.48, jitter: 0.03 })) return;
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
      if (this.playSample('flashlight_click', { gain: 0.42, rate: on ? 1.04 : 0.94, jitter: 0.03 })) return;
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
      if (this.playSample('ammo_pickup', { gain: 0.48, jitter: 0.04 })) return;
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
        if (this.playSample('rifle', { gain: 0.66, bus, jitter: 0.04 })) return;
        this._noiseBurst({ dur: 0.085, freq: 1550 * tone * jitter, q: 0.85, gain: 0.34, bus });
        this._thump({ f0: 175 * jitter, f1: 38, dur: 0.12, gain: 0.38, type: 'sine', bus });
      } else if (weapon === 'shotgun') {
        if (this.playSample('shotgun', { gain: 0.85, bus, jitter: 0.04 })) return;
        this._noiseBurst({ dur: 0.36, freq: 580 * tone, q: 0.45, gain: 0.62, bus });
        this._noiseBurst({ dur: 0.14, freq: 1750 * tone, q: 0.7, gain: 0.36, bus });
        this._thump({ f0: 120, f1: 24, dur: 0.38, gain: 0.68, type: 'sine', bus });
      } else if (weapon === 'smg') {
        if (this.playSample('smg', { gain: 0.52, bus, jitter: 0.05 })) return;
        this._noiseBurst({ dur: 0.06, freq: 1480 * tone * jitter, q: 0.92, gain: 0.24, bus });
        this._thump({ f0: 165 * jitter, f1: 52, dur: 0.065, gain: 0.24, type: 'sine', bus });
      } else {
        if (this.playSample('pistol', { gain: 0.68, bus, jitter: 0.04 })) return;
        this._noiseBurst({ dur: 0.095, freq: 1850 * tone * jitter, q: 1.1, gain: 0.36, bus });
        this._thump({ f0: 215 * jitter, f1: 42, dur: 0.11, gain: 0.36, type: 'sine', bus });
      }
    } catch {
      // Ignore
    }
  }

  playKnifeSlash(hit = false) {
    try {
      if (!this.ensure()) return;
      if (hit && this.playSample('knife', { gain: 0.56, jitter: 0.04 })) return;
      const now = this.ctx.currentTime;
      this._noiseBurst({ dur: hit ? 0.11 : 0.14, freq: hit ? 2400 : 4200, q: 1.4, gain: hit ? 0.3 : 0.16, type: 'highpass' });
      if (hit) {
        this._thump({ f0: 170, f1: 48, dur: 0.13, gain: 0.42, type: 'sine' });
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
      if (hit && this.playSample('bat', { gain: 0.64, jitter: 0.04 })) return;
      this._noiseBurst({ dur: hit ? 0.1 : 0.16, freq: hit ? 850 : 1500, q: 1.2, gain: hit ? 0.28 : 0.12, type: 'lowpass' });
      this._thump({ f0: hit ? 145 : 110, f1: 42, dur: hit ? 0.16 : 0.09, gain: hit ? 0.46 : 0.1, type: 'sine' });
    } catch {
      // Ignore
    }
  }

  playDryFire() {
    try {
      if (!this.ensure() || !this._ready('dry', 200)) return;
      if (this.playSample('empty', { gain: 0.52, jitter: 0.04 })) return;
      this._noiseBurst({ dur: 0.025, freq: 3200, q: 2, gain: 0.12 });
    } catch {
      // Ignore
    }
  }

  // Monstros: kind = 'growl' | 'alert' | 'attack' | 'hurt' | 'death' | 'step'; stereo-panned & distance attenuated
  playEnemySound(kind, enemyType = 'mutant', dist = 8, pan = 0) {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const vol = this._distGain(dist);
      const bus = this._panBus(pan);
      const now = this.ctx.currentTime;
      if (kind === 'growl') {
        if (!this._ready('growl', 3500) || dist > 20) return;
        const sampleKey = enemyType === 'parasite' ? 'zombie_crawler' : 'zombie_growl';
        if (this.playSample(sampleKey, { gain: 0.46 * vol, bus, jitter: 0.04 })) return;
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
        if (this.playSample('zombie_scream', { gain: 0.52 * vol, bus, jitter: 0.04 })) return;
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
      } else if (kind === 'hurt') {
        if (!this._ready('ehurt', 250)) return;
        if (this.playSample('zombie_hurt', { gain: 0.48 * vol, bus, jitter: 0.05 })) return;
        this._thump({ f0: 145, f1: 58, dur: 0.14, gain: 0.24 * vol, type: 'sawtooth', bus });
      } else if (kind === 'death') {
        if (!this._ready('edeath', 300)) return;
        if (this.playSample('zombie_death', { gain: 0.62 * vol, bus, jitter: 0.04 })) return;
        this._thump({ f0: 118, f1: 32, dur: 0.32, gain: 0.36 * vol, type: 'sawtooth', bus });
      } else if (kind === 'step') {
        this.playEnemyStep(enemyType, dist, pan);
      } else if (kind === 'spit') {
        this.playAcidSpit(dist, pan);
      } else if (kind === 'attack') {
        if (!this._ready('eattack', 350)) return;
        if (this.playSample('zombie_attack', { gain: 0.55 * vol, bus, jitter: 0.04 })) return;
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

  _createRadioChain() {
    if (this._radioChainIn) return this._radioChainIn;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 280;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    lp.Q.value = 0.85;
    const shaper = this.ctx.createWaveShaper();
    const samples = 256;
    const curve = new Float32Array(samples);
    const k = 7;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    shaper.curve = curve;
    const out = this.ctx.createGain();
    out.gain.value = 0.92;
    hp.connect(lp);
    lp.connect(shaper);
    shaper.connect(out);
    out.connect(this.sfxGain);
    this._radioChainIn = hp;
    return hp;
  }

  stopRadioDialogue() {
    try {
      if (this._activeRadioSource) {
        this._activeRadioSource.onended = null;
        this._activeRadioSource.stop();
        this._activeRadioSource = null;
      }
      if (this._activeRadioStatic) {
        this._activeRadioStatic.stop();
        this._activeRadioStatic = null;
      }
    } catch {
      this._activeRadioSource = null;
      this._activeRadioStatic = null;
    }
    this._setRadioDuck(false);
  }

  // Radio dialogue player reading from assets/audio/radio/<id>.ogg|.mp3 with silent 404 fallback
  async playRadioDialogue(id, { forceFetch = false, radioEffect = true } = {}) {
    try {
      if (!this.ensure() || !id) return false;
      this.stopRadioDialogue();
      if (!this.radioManifest && this._radioManifestPromise) {
        await this._radioManifestPromise;
      }
      if (radioEffect) this.playRadioSquelch(true);

      const manifestEntry = this.radioManifest?.voices?.[id];
      if (!manifestEntry && !forceFetch) {
        if (radioEffect) this.playRadioStatic(0.45);
        return false;
      }

      let decoded = this.radioBuffers.get(id) || null;
      if (!decoded) {
        const candidates = manifestEntry
          ? [`./assets/audio/radio/${manifestEntry}?v=30`]
          : [`./assets/audio/radio/${id}.ogg?v=30`, `./assets/audio/radio/${id}.mp3?v=30`];
        for (const url of candidates) {
          try {
            const res = await fetch(url);
            if (!res.ok) continue;
            const ab = await res.arrayBuffer();
            decoded = await this.ctx.decodeAudioData(ab);
            this.radioBuffers.set(id, decoded);
            break;
          } catch {
            // Silent 404 / decode fallback
          }
        }
      }
      if (!decoded) {
        if (radioEffect) this.playRadioStatic(0.45);
        return false;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = decoded;
      let sSrc = null;
      if (radioEffect) {
        src.connect(this._createRadioChain());
        const sLen = Math.max(64, Math.floor(this.ctx.sampleRate * Math.min(decoded.duration + 0.2, 8)));
        const sBuf = this.ctx.createBuffer(1, sLen, this.ctx.sampleRate);
        const sData = sBuf.getChannelData(0);
        for (let i = 0; i < sLen; i++) sData[i] = (Math.random() * 2 - 1) * 0.25;
        sSrc = this.ctx.createBufferSource();
        sSrc.buffer = sBuf;
        sSrc.loop = true;
        const sBp = this.ctx.createBiquadFilter();
        sBp.type = 'bandpass';
        sBp.frequency.value = 1750;
        sBp.Q.value = 2.0;
        const sGain = this.ctx.createGain();
        sGain.gain.value = 0.045;
        sSrc.connect(sBp);
        sBp.connect(sGain);
        sGain.connect(this.sfxGain);
      } else {
        const directGain = this.ctx.createGain();
        directGain.gain.value = 0.85;
        src.connect(directGain);
        directGain.connect(this.sfxGain);
      }

      this._activeRadioSource = src;
      this._activeRadioStatic = sSrc;
      this._setRadioDuck(true);
      src.onended = () => {
        if (this._activeRadioSource === src) {
          this.stopRadioDialogue();
          if (radioEffect) this.playRadioSquelch(false);
        }
      };
      if (sSrc) sSrc.start(this.ctx.currentTime);
      src.start(this.ctx.currentTime);
      return true;
    } catch {
      return false;
    }
  }

  playBossBreach() {
    try {
      if (!this.ensure()) return;
      this._thump({ f0: 110, f1: 26, dur: 0.55, gain: 0.42, type: 'sawtooth', bus: this.sfxGain });
      this._noiseBurst({ dur: 0.48, freq: 680, q: 1.1, gain: 0.34, type: 'bandpass', bus: this.sfxGain });
      this._noiseBurst({ dur: 0.32, freq: 1850, q: 2.0, gain: 0.22, type: 'highpass', bus: this._echoBus(true) });
    } catch {
      // Ignore
    }
  }

  playBossRoar() {
    try {
      if (!this.ensure()) return;
      this.playSample('zombie_scream', { gain: 0.55, rate: 0.58, jitter: 0.03, bus: this.sfxGain });
      const now = this.ctx.currentTime;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, now);
      lp.frequency.exponentialRampToValueAtTime(190, now + 1.25);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      lp.connect(g);
      g.connect(this.sfxGain);
      for (const [f0, f1, type] of [[92, 52, 'sawtooth'], [138, 74, 'triangle']]) {
        const osc = this.ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f1, now + 1.22);
        osc.connect(lp);
        osc.start(now);
        osc.stop(now + 1.28);
      }
      this._noiseBurst({ dur: 1.1, freq: 360, q: 1.8, gain: 0.24, type: 'bandpass', bus: this.sfxGain });
    } catch {
      // Ignore
    }
  }

  playAcidSpit(dist = 6, pan = 0) {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (!this._ready('spit', 280)) return;
      const vol = this._distGain(dist);
      const bus = this._panBus(pan);
      this._noiseBurst({ dur: 0.34, freq: 1650, q: 1.6, gain: 0.22 * vol, type: 'bandpass', bus });
      this._noiseBurst({ dur: 0.22, freq: 3100, q: 2.2, gain: 0.14 * vol, type: 'highpass', bus });
      this._thump({ f0: 210, f1: 72, dur: 0.16, gain: 0.18 * vol, type: 'triangle', bus });
    } catch {
      // Ignore
    }
  }

  playBossSlam(dist = 12, pan = 0) {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (!this._ready('bossslam', 1200)) return;
      const vol = Math.max(0.08, Math.min(1, 1.25 - dist / 42));
      const bus = this._panBus(pan);
      this._thump({ f0: 88, f1: 22, dur: 0.65, gain: 0.45 * vol, type: 'sawtooth', bus });
      this._noiseBurst({ dur: 0.42, freq: 420, q: 0.9, gain: 0.28 * vol, type: 'bandpass', bus });
      this._noiseBurst({ dur: 0.28, freq: 1180, q: 2.4, gain: 0.14 * vol, type: 'bandpass', bus: this._echoBus(false) });
      this.playSample('zombie_growl', { gain: 0.38 * vol, rate: 0.56, jitter: 0.04, bus });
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

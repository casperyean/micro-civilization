// ==========================================
// 微文明：帝國崛起 — 音樂與音效引擎 (CC0 BGM + Web Audio SFX)
// ==========================================

class GameAudioManager {
  constructor() {
    this.storageKey = 'micro_civ_audio_v1';
    this.tracks = [
      { id: 'exploration', name: '荒野探索（遠古・古典）', file: 'assets/audio/bgm_exploration.mp3', author: 'RandomMind (CC0)' },
      { id: 'empire',      name: '市集繁華（中古・啟蒙）', file: 'assets/audio/bgm_empire.mp3',      author: 'RandomMind (CC0)' },
      { id: 'feast',       name: '王國盛典（工業・未來）', file: 'assets/audio/bgm_feast.mp3',       author: 'RandomMind (CC0)' },
      { id: 'battle',      name: '鐵血征戰（戰爭衝突）',   file: 'assets/audio/bgm_battle.mp3',      author: 'cynicmusic (CC0)' }
    ];

    const saved = this._loadPrefs();
    this.bgmEnabled = saved.bgmEnabled ?? true;
    this.sfxEnabled = saved.sfxEnabled ?? true;
    this.bgmVolume  = typeof saved.bgmVolume === 'number' ? saved.bgmVolume : 0.32;
    this.sfxVolume  = typeof saved.sfxVolume === 'number' ? saved.sfxVolume : 0.58;
    this.bgmMode    = saved.bgmMode || 'auto'; // 'auto' | trackId

    this.currentTrackId = null;
    this.desiredTrackId = 'exploration';
    this.bgmAudio = null;
    this.fadeTimer = null;
    this.unlocked = false;
    this.ctx = null;

    this._bindUnlock();
  }

  _loadPrefs() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _savePrefs() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify({
        bgmEnabled: this.bgmEnabled,
        sfxEnabled: this.sfxEnabled,
        bgmVolume: this.bgmVolume,
        sfxVolume: this.sfxVolume,
        bgmMode: this.bgmMode
      }));
    } catch {}
  }

  _bindUnlock() {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      this._ensureContext();
      if (this.bgmEnabled) {
        this.playTrack(this.desiredTrackId || 'exploration');
      }
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // ---- BGM 控制 ----

  getTrackMeta(trackId) {
    return this.tracks.find(t => t.id === trackId) || this.tracks[0];
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = !!enabled;
    this._savePrefs();
    if (!this.bgmEnabled) {
      this._fadeOutAndPause();
    } else {
      this.unlocked = true;
      this.playTrack(this.bgmMode === 'auto' ? (this.desiredTrackId || 'exploration') : this.bgmMode);
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = !!enabled;
    this._savePrefs();
    if (this.sfxEnabled) this.playSfx('click');
  }

  setBgmVolume(vol) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    this._savePrefs();
    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.volume = this.bgmVolume;
    }
  }

  setSfxVolume(vol) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    this._savePrefs();
  }

  setBgmMode(mode) {
    this.bgmMode = mode || 'auto';
    this._savePrefs();
    if (this.bgmMode !== 'auto') {
      this.desiredTrackId = this.bgmMode;
      if (this.bgmEnabled) this.playTrack(this.bgmMode);
    }
  }

  // 依據遊戲時代與戰爭狀態自動切換配樂
  syncWithGame(game) {
    if (!game || !game.civs || !game.civs.player) return;
    if (this.bgmMode !== 'auto') {
      this.desiredTrackId = this.bgmMode;
      if (this.bgmEnabled && this.unlocked && this.currentTrackId !== this.bgmMode) {
        this.playTrack(this.bgmMode);
      }
      return;
    }

    const player = game.civs.player;
    const atWar = Object.values(game.civs).some(
      c => c.id !== 'player' && c.alive !== false && player.relations?.[c.id] === 'war'
    );
    const cityUnderWar = (game.cities || []).some(
      c => c.civId === 'player' && typeof game.isCityUnderWar === 'function' && game.isCityUnderWar(c)
    );

    let nextId = 'exploration';
    if (atWar || cityUnderWar) {
      nextId = 'battle';
    } else {
      let era = 0;
      if (typeof GAME_DATA !== 'undefined' && GAME_DATA.TECHS && Array.isArray(player.techs)) {
        for (const tId of player.techs) {
          const e = GAME_DATA.TECHS[tId]?.era ?? 0;
          if (e > era) era = e;
        }
      }
      if (era <= 1) nextId = 'exploration';
      else if (era <= 3) nextId = 'empire';
      else nextId = 'feast';
    }

    this.desiredTrackId = nextId;
    if (this.bgmEnabled && this.unlocked && this.currentTrackId !== nextId) {
      this.playTrack(nextId);
    }
  }

  playTrack(trackId) {
    const meta = this.getTrackMeta(trackId);
    this.desiredTrackId = meta.id;
    if (!this.bgmEnabled || !this.unlocked) return;

    if (this.currentTrackId === meta.id && this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.volume = this.bgmVolume;
      return;
    }

    const oldAudio = this.bgmAudio;
    const newAudio = new Audio(meta.file);
    newAudio.loop = true;
    newAudio.volume = 0;
    newAudio.preload = 'auto';

    this.bgmAudio = newAudio;
    this.currentTrackId = meta.id;

    const playPromise = newAudio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // 若瀏覽器尚未解鎖自動播放，等下次點擊再播
      });
    }

    // 淡出舊曲、淡入新曲
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    let step = 0;
    const steps = 20;
    const startOldVol = oldAudio ? oldAudio.volume : 0;
    this.fadeTimer = setInterval(() => {
      step++;
      const t = step / steps;
      if (this.bgmAudio === newAudio) {
        newAudio.volume = Math.min(this.bgmVolume, this.bgmVolume * t);
      }
      if (oldAudio) {
        oldAudio.volume = Math.max(0, startOldVol * (1 - t));
      }
      if (step >= steps) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        if (oldAudio) {
          oldAudio.pause();
          oldAudio.src = '';
        }
      }
    }, 60);
  }

  _fadeOutAndPause() {
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    const audio = this.bgmAudio;
    if (!audio) return;
    const startVol = audio.volume;
    let step = 0;
    const steps = 10;
    this.fadeTimer = setInterval(() => {
      step++;
      audio.volume = Math.max(0, startVol * (1 - step / steps));
      if (step >= steps) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        audio.pause();
      }
    }, 35);
  }

  // ---- Web Audio 合成音效 (SFX) ----

  playSfx(type) {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = this.sfxVolume;

    switch (type) {
      case 'click':
        this._tone(ctx, 'triangle', 680, 420, now, 0.055, vol * 0.22);
        break;

      case 'select':
        this._tone(ctx, 'sine', 520, 740, now, 0.08, vol * 0.22);
        break;

      case 'move':
        // 腳步／行軍雙拍
        this._noiseBurst(ctx, now, 0.045, 550, vol * 0.22);
        this._tone(ctx, 'triangle', 145, 85, now, 0.06, vol * 0.26);
        this._noiseBurst(ctx, now + 0.085, 0.045, 480, vol * 0.18);
        this._tone(ctx, 'triangle', 130, 78, now + 0.085, 0.06, vol * 0.22);
        break;

      case 'attack_melee':
        // 刀劍交鋒 + 重擊
        this._noiseBurst(ctx, now, 0.11, 2400, vol * 0.36);
        this._tone(ctx, 'sawtooth', 980, 320, now, 0.12, vol * 0.22);
        this._tone(ctx, 'sine', 160, 52, now + 0.03, 0.16, vol * 0.42);
        break;

      case 'attack_ranged':
        // 砲火／箭矢呼嘯 + 命中爆發
        this._tone(ctx, 'sine', 520, 140, now, 0.14, vol * 0.24);
        this._noiseBurst(ctx, now + 0.06, 0.22, 620, vol * 0.40);
        this._tone(ctx, 'triangle', 120, 42, now + 0.06, 0.24, vol * 0.38);
        break;

      case 'city_found':
        // 建城號角（上行大三和弦）
        this._noteSeq(ctx, [261.6, 329.6, 392.0, 523.3], 'triangle', now, 0.11, 0.24, vol * 0.32);
        break;

      case 'build_complete':
        // 建築完工清脆和弦
        this._noteSeq(ctx, [440, 554.4, 659.3], 'sine', now, 0.07, 0.22, vol * 0.26);
        break;

      case 'wonder_complete':
        // 世界奇觀落成宏偉琶音
        this._noteSeq(ctx, [261.6, 329.6, 392.0, 523.3, 659.3, 784.0], 'triangle', now, 0.09, 0.36, vol * 0.34);
        break;

      case 'tech_complete':
        // 科技突破星光琶音
        this._noteSeq(ctx, [523.3, 659.3, 784.0, 1046.5], 'sine', now, 0.075, 0.28, vol * 0.28);
        break;

      case 'gold':
        // 金幣叮噹聲
        this._tone(ctx, 'sine', 1318.5, 1318.5, now, 0.09, vol * 0.22);
        this._tone(ctx, 'sine', 1760.0, 1760.0, now + 0.07, 0.15, vol * 0.24);
        break;

      case 'turn_end':
        // 戰鼓低鳴（回合推進）
        this._tone(ctx, 'sine', 135, 58, now, 0.19, vol * 0.38);
        this._noiseBurst(ctx, now, 0.06, 400, vol * 0.16);
        break;

      case 'war':
        // 宣戰低沉銅管號角
        this._tone(ctx, 'sawtooth', 146.8, 138.6, now, 0.36, vol * 0.26);
        this._tone(ctx, 'sawtooth', 110.0, 103.8, now + 0.24, 0.52, vol * 0.30);
        break;

      case 'diplomacy':
        // 外交和平豎琴和弦
        this._noteSeq(ctx, [392.0, 493.9, 587.3, 784.0], 'sine', now, 0.06, 0.32, vol * 0.24);
        break;

      case 'event_good':
        this._noteSeq(ctx, [587.3, 740.0, 880.0, 1174.7], 'triangle', now, 0.07, 0.24, vol * 0.26);
        break;

      case 'event_bad':
        this._tone(ctx, 'sawtooth', 220, 146.8, now, 0.28, vol * 0.24);
        this._tone(ctx, 'sine', 110, 73.4, now + 0.12, 0.36, vol * 0.32);
        break;

      case 'victory':
        this._noteSeq(ctx, [261.6, 329.6, 392.0, 523.3, 659.3, 784.0, 1046.5], 'triangle', now, 0.10, 0.42, vol * 0.36);
        break;

      case 'defeat':
        this._noteSeq(ctx, [392.0, 349.2, 311.1, 261.6], 'sawtooth', now, 0.18, 0.35, vol * 0.22);
        break;
    }
  }

  _tone(ctx, wave, startFreq, endFreq, startTime, duration, peakGain) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _noteSeq(ctx, freqs, wave, startTime, stepSec, noteDur, peakGain) {
    freqs.forEach((f, idx) => {
      this._tone(ctx, wave, f, f, startTime + idx * stepSec, noteDur, peakGain);
    });
  }

  _noiseBurst(ctx, startTime, duration, filterFreq, peakGain) {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
  }
}

window.AudioManager = new GameAudioManager();

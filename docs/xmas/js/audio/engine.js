/* 程序化圣诞氛围音乐 + 音效，支持自定义 bgm.mp3 覆盖。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;

  const BPM = 68;
  const EIGHTH = 60 / BPM / 2;
  const BAR = EIGHTH * 6;

  const CHORDS = [
    { notes: [50, 54, 57, 61], bass: 38 }, // Dmaj7
    { notes: [47, 50, 54, 57], bass: 35 }, // Bm7
    { notes: [43, 47, 50, 54], bass: 31 }, // Gmaj7
    { notes: [45, 50, 52, 55], bass: 33 } // A7sus4
  ];

  /* 稀疏的音乐盒动机：bar, 第几个八分音符, midi, 力度 */
  const MOTIF = [
    [0, 0, 74, 0.5], [0, 3, 69, 0.38], [0, 4, 71, 0.3],
    [1, 2, 66, 0.42], [1, 5, 71, 0.28],
    [2, 1, 74, 0.5], [2, 3, 78, 0.34], [2, 4, 76, 0.26],
    [3, 0, 69, 0.4], [3, 2, 66, 0.32], [3, 5, 62, 0.3]
  ];

  const engine = {
    ctx: null,
    master: null,
    musicBus: null,
    sfxBus: null,
    padBus: null,
    reverb: null,
    wet: null,
    musicOn: true,
    sfxOn: true,
    started: false,
    source: 'synth', // synth | file
    customEl: null,
    _timer: null,
    _nextTime: 0,
    _step: 0,
    _loopCount: 0,

    init() {
      return this;
    },

    _ensure() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 18;
      comp.ratio.value = 3;
      comp.attack.value = 0.01;
      comp.release.value = 0.3;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;

      const reverb = ctx.createConvolver();
      reverb.buffer = this._makeIR(ctx, 2.6, 2.4);
      const wet = ctx.createGain();
      wet.gain.value = 0.36;
      reverb.connect(wet);
      wet.connect(master);
      this.reverb = reverb;
      this.wet = wet;

      const musicBus = ctx.createGain();
      musicBus.gain.value = 0.9;
      musicBus.connect(master);
      musicBus.connect(reverb);
      this.musicBus = musicBus;

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.85;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;

      const padBus = ctx.createGain();
      padBus.gain.value = 0.9;
      padBus.connect(musicBus);
      this.padBus = padBus;

      this._noiseBuffer = this._makeNoise(ctx, 2.0);
      return ctx;
    },

    _makeIR(ctx, seconds, decay) {
      const rate = ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buf = ctx.createBuffer(2, len, rate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const n = Math.random() * 2 - 1;
          last = last * 0.6 + n * 0.4; // 稍微低通，混响更柔
          const env = Math.pow(1 - t, decay) * (i < rate * 0.008 ? i / (rate * 0.008) : 1);
          d[i] = last * env * 0.5;
        }
      }
      return buf;
    },

    _makeNoise(ctx, seconds) {
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        // 简单粉噪
        b0 = 0.99765 * b0 + white * 0.099;
        b1 = 0.963 * b1 + white * 0.2965;
        b2 = 0.57 * b2 + white * 1.0526;
        d[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
      }
      return buf;
    },

    _midiToFreq(m) {
      return 440 * Math.pow(2, (m - 69) / 12);
    },

    /* ---------- 自定义曲目探测 ---------- */
    _probeCustom() {
      return new Promise((resolve) => {
        const el = new Audio();
        el.loop = true;
        el.preload = 'auto';
        el.volume = 0.55;
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          el.removeEventListener('canplaythrough', onOk);
          el.removeEventListener('loadeddata', onOk);
          el.removeEventListener('error', onErr);
          resolve(ok ? el : null);
        };
        const onOk = () => finish(true);
        const onErr = () => finish(false);
        el.addEventListener('canplaythrough', onOk, { once: true });
        el.addEventListener('loadeddata', onOk, { once: true });
        el.addEventListener('error', onErr, { once: true });
        el.src = 'assets/music/bgm.mp3';
        try {
          el.load();
        } catch (e) {
          finish(false);
        }
        setTimeout(() => finish(false), 1500);
      });
    },

    async start() {
      if (this.started) {
        if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
        return;
      }
      const ctx = this._ensure();
      if (!ctx) return;
      this.started = true;
      try {
        await ctx.resume();
      } catch (e) {}

      const el = await this._probeCustom();
      if (el) {
        try {
          const src = ctx.createMediaElementSource(el);
          src.connect(this.musicBus);
          this.customEl = el;
          this.source = 'file';
        } catch (e) {
          this.customEl = el;
          this.source = 'file';
          el.volume = 0.5;
        }
      }

      this.master.gain.cancelScheduledValues(ctx.currentTime);
      this.master.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 3.0);

      if (this.source === 'file' && this.customEl) {
        if (this.musicOn) {
          const p = this.customEl.play();
          if (p && p.catch) p.catch(() => {});
        }
      } else {
        this._startSynth();
      }
      document.addEventListener('visibilitychange', () => this._onVisibility());
    },

    _startSynth() {
      const ctx = this.ctx;
      this._nextTime = ctx.currentTime + 0.15;
      this._step = 0;
      this._loopCount = 0;
      // 房间底噪
      const air = ctx.createBufferSource();
      air.buffer = this._noiseBuffer;
      air.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.05;
      air.connect(lp);
      lp.connect(airGain);
      airGain.connect(this.musicBus);
      air.start();
      this._air = airGain;

      clearInterval(this._timer);
      this._timer = setInterval(() => this._tick(), 25);
      this._tick();
    },

    _tick() {
      if (!this.ctx || !this.musicOn || this.source === 'file') return;
      const horizon = this.ctx.currentTime + 0.15;
      let guard = 0;
      while (this._nextTime < horizon && guard++ < 40) {
        this._scheduleStep(this._step, this._nextTime);
        this._nextTime += EIGHTH;
        this._step++;
        if (this._step >= 24) {
          this._step = 0;
          this._loopCount++;
        }
      }
    },

    _scheduleStep(step, time) {
      const bar = Math.floor(step / 6);
      const eighth = step % 6;
      const chord = CHORDS[bar % 4];
      const ctx = this.ctx;

      // 每小节头：低音 + 和声垫 + 铃
      if (eighth === 0) {
        this._bass(this._midiToFreq(chord.bass), time, BAR * 0.98, 0.22);
        this._pad(chord.notes, time, BAR, bar);
        if (bar % 2 === 0) this._bell(time + 0.02, bar % 4 === 0 ? -0.5 : 0.5);
      }

      // 旋律
      for (let i = 0; i < MOTIF.length; i++) {
        const m = MOTIF[i];
        if (m[0] === bar && m[1] === eighth) {
          const jitter = (Math.random() - 0.5) * 0.012;
          const vel = m[3] * (0.85 + Math.random() * 0.3) * (this._loopCount % 2 === 1 ? 0.85 : 1);
          this._musicBox(this._midiToFreq(m[2]), time + jitter, vel);
          if (this._loopCount % 3 === 2 && Math.random() > 0.55) {
            this._musicBox(this._midiToFreq(m[2] + 12), time + jitter + EIGHTH * 0.5, vel * 0.35);
          }
        }
      }
    },

    _bass(freq, time, dur, gain) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(gain, time + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.9);
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(time);
      osc.stop(time + dur + 0.1);
    },

    _pad(notes, time, dur, bar) {
      const ctx = this.ctx;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(900, time);
      filt.frequency.linearRampToValueAtTime(1500, time + dur * 0.5);
      filt.Q.value = 0.4;
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.0001, time);
      bus.gain.linearRampToValueAtTime(0.14, time + Math.min(2.6, dur * 0.7));
      bus.gain.linearRampToValueAtTime(0.0001, time + dur * 1.02);
      filt.connect(bus);
      bus.connect(this.padBus);
      notes.forEach((n, i) => {
        [-4, 0, 5].forEach((cents, k) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = this._midiToFreq(n);
          osc.detune.value = cents + (bar % 2 ? 2 : -2);
          const g = ctx.createGain();
          g.gain.value = 0.075 / (1 + k * 0.4);
          const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          if (pan) pan.pan.value = ((i / (notes.length - 1)) * 2 - 1) * 0.45;
          osc.connect(g);
          if (pan) {
            g.connect(pan);
            pan.connect(filt);
          } else {
            g.connect(filt);
          }
          osc.start(time);
          osc.stop(time + dur * 1.1 + 0.2);
        });
      });
    },

    _musicBox(freq, time, vel) {
      const ctx = this.ctx;
      const bus = ctx.createGain();
      bus.gain.value = vel * 0.3;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) {
        pan.pan.value = (freq % 1) * 0.2 - 0.1 + (Math.random() - 0.5) * 0.3;
        bus.connect(pan);
        pan.connect(this.musicBus);
      } else {
        bus.connect(this.musicBus);
      }
      const partials = [
        [1, 1],
        [2.01, 0.22],
        [3.02, 0.08]
      ];
      partials.forEach(([ratio, amp]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * ratio;
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(amp, time + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 1.5 / Math.sqrt(ratio));
        osc.connect(g);
        g.connect(bus);
        osc.start(time);
        osc.stop(time + 1.6);
      });
    },

    _bell(time, pan) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5200;
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.07, time + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.9);
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.connect(bp);
      bp.connect(g);
      if (p) {
        p.pan.value = pan;
        g.connect(p);
        p.connect(this.musicBus);
      } else {
        g.connect(this.musicBus);
      }
      src.start(time);
      src.stop(time + 1.0);
    },

    /* ---------- 音效 ---------- */
    chime(kind) {
      if (!this.ctx || !this.sfxOn) return;
      const ctx = this.ctx;
      const now = ctx.currentTime + 0.01;
      const base = kind === 'star' ? 880 : kind === 'bauble' ? 1174 : 987;
      const scale = [1, 1.5, 2, 3];
      scale.forEach((r, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = base * r * (1 + (Math.random() - 0.5) * 0.004);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.1 / (i + 1.4), now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4 / (1 + i * 0.5));
        osc.connect(g);
        g.connect(this.sfxBus);
        osc.start(now);
        osc.stop(now + 1.6);
      });
      if (kind === 'star') this.sparkle();
    },

    sparkle() {
      if (!this.ctx || !this.sfxOn) return;
      const ctx = this.ctx;
      const now = ctx.currentTime + 0.02;
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.5;
      bp.frequency.setValueAtTime(600, now);
      bp.frequency.exponentialRampToValueAtTime(5200, now + 0.45);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(now);
      src.stop(now + 0.7);
    },

    tick() {
      if (!this.ctx || !this.sfxOn) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1800;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.03, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.1);
    },

    /* ---------- 开关 ---------- */
    setMusic(on) {
      this.musicOn = on;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(on ? 0.9 : 0.0001, t, 0.4);
      if (this.customEl) {
        if (on) {
          const p = this.customEl.play();
          if (p && p.catch) p.catch(() => {});
        } else {
          this.customEl.pause();
        }
      }
    },

    setSfx(on) {
      this.sfxOn = on;
      if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(on ? 0.85 : 0.0001, this.ctx.currentTime, 0.2);
    },

    _onVisibility() {
      if (!this.ctx) return;
      if (document.hidden) {
        this.ctx.suspend().catch(() => {});
      } else if (this.musicOn) {
        this.ctx.resume().catch(() => {});
      }
    },

    get sourceLabel() {
      return this.source === 'file' ? '自定义曲目 bgm.mp3' : '程序生成氛围乐';
    }
  };

  window.XMAS.Audio = engine;
})();
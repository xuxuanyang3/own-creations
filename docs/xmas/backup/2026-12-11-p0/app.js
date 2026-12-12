/* 渲染器、主循环、自适应画质。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;

  const App = {
    renderer: null,
    scene: null,
    camera: null,
    canvas: null,
    time: 0,
    dt: 0,
    qualityLevel: 2, // 2 高 1 中 0 低
    _updaters: [],
    _qualityCbs: [],
    _samples: [],
    _sampleStart: 0,
    _paused: false,
    _lost: false,
    fps: 60,

    init(canvas) {
      this.canvas = canvas;
      // 渲染器降级链：高配 → 普通 → 低功耗。任何一档能拿到上下文就继续，全失败才报错。
      const presets = [
        { antialias: true, powerPreference: 'high-performance' },
        { antialias: false, powerPreference: 'default' },
        { antialias: false, powerPreference: 'low-power' }
      ];
      let renderer = null;
      let lastError = null;
      for (let i = 0; i < presets.length && !renderer; i++) {
        try {
          const r = new THREE.WebGLRenderer(
            Object.assign(
              {
                canvas: canvas,
                alpha: false,
                stencil: false,
                failIfMajorPerformanceCaveat: false
              },
              presets[i]
            )
          );
          const gl = r.getContext();
          if (gl && !gl.isContextLost()) {
            renderer = r;
            this.renderMode = i;
          } else if (r.dispose) {
            r.dispose();
          }
        } catch (err) {
          lastError = err;
        }
      }
      if (!renderer) throw lastError || new Error('WebGL context unavailable');

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = this.renderMode === 0;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (this.renderMode > 0) document.body.classList.add('is-degraded');
      this.renderer = renderer;

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x0a1526, 0.026);
      scene.background = new THREE.Color(0x050b18);
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 140);
      camera.position.set(0, 2.15, 9.0);
      this.camera = camera;

      this._onResize = U.debounce
        ? U.debounce(this.resize.bind(this), 120)
        : this.resize.bind(this);
      window.addEventListener('resize', this._onResize);
      window.addEventListener('orientationchange', this._onResize);

      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this._lost = true;
      });
      canvas.addEventListener('webglcontextrestored', () => {
        this._lost = false;
      });
    },

    resize() {
      if (!this.renderer) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    },

    onFrame(fn) {
      this._updaters.push(fn);
    },

    onQualityChange(fn) {
      this._qualityCbs.push(fn);
    },

    setQuality(level) {
      if (level === this.qualityLevel) return;
      this.qualityLevel = level;
      const dpr = level === 2 ? Math.min(window.devicePixelRatio || 1, 2) : level === 1 ? 1.25 : 1.0;
      this.renderer.setPixelRatio(dpr);
      this.resize();
      this._qualityCbs.forEach((f) => f(level));
    },

    start() {
      const clock = new THREE.Clock();
      const loop = () => {
        requestAnimationFrame(loop);
        const raw = clock.getDelta();
        const dt = Math.min(raw, 0.1);
        if (this._lost || this._paused) return;
        this.time += dt;
        this.dt = dt;
        this.fps = this.fps * 0.92 + (1 / Math.max(dt, 1e-4)) * 0.08;
        for (let i = 0; i < this._updaters.length; i++) this._updaters[i](this.time, dt);
        this.renderer.render(this.scene, this.camera);
        this._monitor(raw);
      };
      loop();
    },

    _monitor(raw) {
      if (this.time < 4) return;
      this._samples.push(raw);
      if (this._samples.length > 180) this._samples.shift();
      if (this._samples.length === 180 && this.time - this._sampleStart > 6) {
        this._sampleStart = this.time;
        const avg = this._samples.reduce((a, b) => a + b, 0) / this._samples.length;
        this._samples.length = 0;
        if (avg > 0.028 && this.qualityLevel > 0) this.setQuality(this.qualityLevel - 1);
        else if (avg > 0.022 && this.qualityLevel > 1) this.setQuality(1);
      }
    },

    setPaused(p) {
      this._paused = p;
    }
  };

  window.XMAS.App = App;
})();
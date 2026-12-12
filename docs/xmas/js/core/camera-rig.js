/* 自定义轨道控制：阻尼、触摸、滚轮、空闲漂浮、点击判定。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const U = window.XMAS.U;

  const HOME = { theta: 0, phi: 1.55, radius: 9.0 };

  function CameraRig(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(0, 1.95, 0);

    this.cur = { theta: HOME.theta, phi: HOME.phi, radius: HOME.radius };
    this.goal = { theta: HOME.theta, phi: HOME.phi, radius: HOME.radius };

    this.minPhi = 0.7;
    this.maxPhi = 1.76;
    /* 相机贴地保护：y = target.y + r·cosφ，φ 越大机位越低。
       低机位必须随拉远收紧，否则 r=13.5 时相机会钻到雪地以下，看见穿模的地底 */
    this.groundSafeY = 0.62;
    this.minRadius = 4.6;
    this.maxRadius = 13.5;

    this.tapCallback = null;
    this.enabled = true;
    this.lastInput = -100;
    this.driftAmp = 0;
    this.drift = 0;
    this._t = 0;

    this.pointers = new Map();
    this._drag = null;
    this._pinch = null;

    this._bind();
    this._apply(0);
  }

  /* 当前半径下允许的最大仰角：保证相机 y ≥ groundSafeY */
  CameraRig.prototype._phiMaxFor = function (radius) {
    const cosMin = U.clamp((this.groundSafeY - this.target.y) / Math.max(radius, 0.001), -1, 1);
    return Math.min(this.maxPhi, Math.acos(cosMin));
  };

  CameraRig.prototype._bind = function () {
    const dom = this.dom;
    const self = this;
    dom.style.touchAction = 'none';

    dom.addEventListener('pointerdown', (e) => {
      if (!self.enabled) return;
      dom.setPointerCapture && dom.setPointerCapture(e.pointerId);
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      self.lastInput = self._t;
      if (self._fly) {
        self._fly = null;
        self.goal.theta = self.cur.theta;
        self.goal.phi = self.cur.phi;
        self.goal.radius = self.cur.radius;
      }
      if (self.pointers.size === 1) {
        self._drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, startX: e.clientX, startY: e.clientY };
      } else if (self.pointers.size === 2) {
        const pts = Array.from(self.pointers.values());
        self._pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), radius: self.goal.radius };
        if (self._drag) self._drag.moved = 999;
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (!self.enabled) return;
      if (!self.pointers.has(e.pointerId)) return;
      const prev = self.pointers.get(e.pointerId);
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      self.lastInput = self._t;

      if (self.pointers.size === 1 && self._drag) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        self._drag.moved += Math.abs(dx) + Math.abs(dy);
        const k = 0.0042 * (self.cur.radius / 9);
        self.goal.theta -= dx * k;
        self.goal.phi = U.clamp(self.goal.phi - dy * k * 0.85, self.minPhi, self._phiMaxFor(self.cur.radius));
      } else if (self.pointers.size === 2 && self._pinch) {
        const pts = Array.from(self.pointers.values());
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (d > 4) {
          self.goal.radius = U.clamp(self._pinch.radius * (self._pinch.dist / d), self.minRadius, self.maxRadius);
          self.goal.phi = Math.min(self.goal.phi, self._phiMaxFor(self.goal.radius));
        }
      }
    });

    const end = (e) => {
      if (!self.pointers.has(e.pointerId)) return;
      self.pointers.delete(e.pointerId);
      if (self.pointers.size < 2) self._pinch = null;
      if (self.pointers.size === 0) {
        const d = self._drag;
        self._drag = null;
        if (d && d.moved < 7 && performance.now() - d.t < 420 && self.tapCallback) {
          self.tapCallback(e.clientX, e.clientY);
        }
      }
    };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);

    dom.addEventListener(
      'wheel',
      (e) => {
        if (!self.enabled) return;
        e.preventDefault();
        self.lastInput = self._t;
        const factor = Math.exp((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0011);
        self.goal.radius = U.clamp(self.goal.radius * factor, self.minRadius, self.maxRadius);
        self.goal.phi = Math.min(self.goal.phi, self._phiMaxFor(self.goal.radius));
      },
      { passive: false }
    );
  };

  CameraRig.prototype.flyTo = function (theta, phi, radius, duration) {
    const r = U.clamp(radius, this.minRadius, this.maxRadius);
    const p = U.clamp(phi, this.minPhi, this._phiMaxFor(r));
    this._fly = {
      from: { theta: this.cur.theta, phi: this.cur.phi, radius: this.cur.radius },
      to: { theta, phi: p, radius: r },
      t: 0,
      dur: duration || 4
    };
    this.goal.theta = theta;
    this.goal.phi = p;
    this.goal.radius = r;
  };

  CameraRig.prototype.snapTo = function (theta, phi, radius) {
    const r = U.clamp(radius, this.minRadius, this.maxRadius);
    this._fly = null;
    this.cur.theta = this.goal.theta = theta;
    this.cur.phi = this.goal.phi = U.clamp(phi, this.minPhi, this._phiMaxFor(r));
    this.cur.radius = this.goal.radius = r;
    this._apply(0);
  };

  CameraRig.prototype.update = function (dt, t) {
    this._t = t;
    if (this._fly) {
      const f = this._fly;
      f.t += dt;
      const k = U.easeInOutCubic(U.clamp(f.t / f.dur, 0, 1));
      this.cur.theta = U.lerp(f.from.theta, f.to.theta, k);
      this.cur.phi = U.lerp(f.from.phi, f.to.phi, k);
      this.cur.radius = U.lerp(f.from.radius, f.to.radius, k);
      if (f.t >= f.dur) this._fly = null;
      this.drift = U.lerp(this.drift, 0, 1 - Math.exp(-2 * dt));
      this._apply(this.drift);
      return;
    }
    const kRot = 1 - Math.exp(-9 * dt);
    const kZoom = 1 - Math.exp(-6 * dt);
    this.cur.theta = U.lerp(this.cur.theta, this.goal.theta, kRot);
    this.cur.phi = U.lerp(this.cur.phi, this.goal.phi, kRot);
    this.cur.radius = U.lerp(this.cur.radius, this.goal.radius, kZoom);

    /* 拉远回弹时半径会变大，仰角上限随之收紧；在这里再钳一次，
       保证任何输入顺序（先仰视再滚轮拉远）相机都不会沉到地下 */
    const phiLimit = this._phiMaxFor(this.cur.radius);
    if (this.cur.phi > phiLimit) {
      this.cur.phi = phiLimit;
      this.goal.phi = Math.min(this.goal.phi, phiLimit);
    }

    const idle = t - this.lastInput > 6;
    this.driftAmp = U.lerp(this.driftAmp, idle ? 1 : 0, 1 - Math.exp(-0.7 * dt));
    const target = Math.sin(t * 0.11) * 0.0125 + Math.sin(t * 0.043 + 1.7) * 0.006;
    this.drift = U.lerp(this.drift, target * this.driftAmp, 1 - Math.exp(-0.5 * dt));

    this._apply(this.drift);
  };

  CameraRig.prototype._apply = function (drift) {
    const p = this.camera.position;
    const sp = Math.sin(this.cur.phi);
    const cp = Math.cos(this.cur.phi);
    const theta = this.cur.theta + (drift || 0);
    p.set(
      this.target.x + this.cur.radius * sp * Math.sin(theta),
      this.target.y + this.cur.radius * cp,
      this.target.z + this.cur.radius * sp * Math.cos(theta)
    );
    this.camera.lookAt(this.target);
  };

  CameraRig.prototype.getState = function () {
    return { theta: this.cur.theta, phi: this.cur.phi, radius: this.cur.radius };
  };

  window.XMAS.CameraRig = CameraRig;
  window.XMAS.CAMERA_HOME = HOME;
})();
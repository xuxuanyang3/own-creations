/* 三级持久化：IndexedDB -> localStorage -> 内存。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';

  const DB_NAME = 'xmas-tree-v1';
  const STORE = 'kv';
  const LS_PREFIX = 'xmas.v1.';
  const LS_LIMIT = 4.2 * 1024 * 1024;

  const state = {
    mode: 'memory', // idb | local | memory
    db: null,
    mem: new Map(),
    lsBytes: 0
  };

  function openDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      let settled = false;
      const done = (v) => {
        if (!settled) {
          settled = true;
          resolve(v);
        }
      };
      let req;
      try {
        req = indexedDB.open(DB_NAME, 1);
      } catch (e) {
        return done(null);
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'k' });
      };
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
      window.setTimeout(() => done(null), 1500);
    });
  }

  function idbGet(k) {
    return new Promise((resolve) => {
      try {
        const tx = state.db.transaction(STORE, 'readonly');
        const r = tx.objectStore(STORE).get(k);
        r.onsuccess = () => resolve(r.result ? r.result.v : undefined);
        r.onerror = () => resolve(undefined);
      } catch (e) {
        resolve(undefined);
      }
    });
  }

  function idbSet(k, v) {
    return new Promise((resolve) => {
      try {
        const tx = state.db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put({ k, v, t: Date.now() });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  function idbDel(k) {
    return new Promise((resolve) => {
      try {
        const tx = state.db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(k);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  function idbAll() {
    return new Promise((resolve) => {
      const out = {};
      try {
        const tx = state.db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).openCursor();
        req.onsuccess = () => {
          const cur = req.result;
          if (!cur) return resolve(out);
          out[cur.value.k] = cur.value.v;
          cur.continue();
        };
        req.onerror = () => resolve(out);
      } catch (e) {
        resolve(out);
      }
    });
  }

  function lsGet(k) {
    try {
      const raw = localStorage.getItem(LS_PREFIX + k);
      return raw == null ? undefined : JSON.parse(raw);
    } catch (e) {
      return undefined;
    }
  }

  function lsSet(k, v) {
    try {
      const raw = JSON.stringify(v);
      const key = LS_PREFIX + k;
      const prev = localStorage.getItem(key);
      const used = state.lsBytes - (prev ? prev.length * 2 : 0) + raw.length * 2;
      if (used > LS_LIMIT) return false;
      localStorage.setItem(key, raw);
      state.lsBytes = used;
      return true;
    } catch (e) {
      return false;
    }
  }

  function lsDel(k) {
    try {
      const key = LS_PREFIX + k;
      const prev = localStorage.getItem(key);
      if (prev) state.lsBytes -= prev.length * 2;
      localStorage.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  }

  const Store = {
    get mode() {
      return state.mode;
    },
    get persistent() {
      return state.mode !== 'memory';
    },

    async init() {
      state.db = await openDB();
      if (state.db) {
        state.mode = 'idb';
        return state.mode;
      }
      // localStorage 探测
      try {
        const probe = LS_PREFIX + '__probe__';
        localStorage.setItem(probe, '1');
        localStorage.removeItem(probe);
        state.mode = 'local';
        state.lsBytes = 0;
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key || key.indexOf(LS_PREFIX) !== 0) continue;
          const raw = localStorage.getItem(key) || '';
          // key + value 的 UTF-16 字节数；只算 key 会让 LS_LIMIT 严重失真
          state.lsBytes += (key.length + raw.length) * 2;
        }
      } catch (e) {
        state.mode = 'memory';
      }
      return state.mode;
    },

    async get(k) {
      // 本次会话写入失败的值留在内存覆盖层里：界面保持连续，但不假装已持久化
      if (state.mem.has(k)) return state.mem.get(k);
      if (state.mode === 'idb') return idbGet(k);
      if (state.mode === 'local') return lsGet(k);
      return state.mem.get(k);
    },

    async set(k, v) {
      if (state.mode === 'idb') {
        if (await idbSet(k, v)) return true;
        // 写失败不改存储模式：UI 里仍显示真实模式，调用方负责提示
        state.mem.set(k, v);
        return false;
      }
      if (state.mode === 'local') {
        if (lsSet(k, v)) return true;
        state.mem.set(k, v);
        return false;
      }
      state.mem.set(k, v);
      return true;
    },

    async del(k) {
      state.mem.delete(k);
      if (state.mode === 'idb') return idbDel(k);
      if (state.mode === 'local') return lsDel(k);
      return true;
    },

    async all() {
      const out = {};
      if (state.mode === 'idb') {
        Object.assign(out, await idbAll());
      } else if (state.mode === 'local') {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.indexOf(LS_PREFIX) === 0) {
              try {
                out[key.slice(LS_PREFIX.length)] = JSON.parse(localStorage.getItem(key));
              } catch (e) {}
            }
          }
        } catch (e) {}
      }
      // 未落盘的内存覆盖层最后合并，导出内容与界面一致
      state.mem.forEach((v, k) => (out[k] = v));
      return out;
    },

    async getPhoto(slotId) {
      return this.get('photo:' + slotId);
    },
    async setPhoto(slotId, data) {
      return this.set('photo:' + slotId, data);
    },
    async removePhoto(slotId) {
      return this.del('photo:' + slotId);
    },
    async getGreeting() {
      return this.get('greeting');
    },
    async setGreeting(data) {
      return this.set('greeting', data);
    },
    async getPrefs() {
      return (await this.get('prefs')) || {};
    },
    async setPrefs(data) {
      return this.set('prefs', data);
    },
    // 只改写说明文字：不重写 dataUrl，避免为了改一行字整张图重新编码落盘
    // caption.<id> 是标题的唯一权威来源；photo:<id> 里的 caption 字段只作旧版兼容
    async patchCaption(slotId, text) {
      return this.set('caption.' + slotId, text);
    },
    async getCaption(slotId) {
      return this.get('caption.' + slotId);
    },
    async removeCaption(slotId) {
      return this.del('caption.' + slotId);
    }
  };

  window.XMAS.Store = Store;
})();
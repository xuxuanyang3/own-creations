/* 只读数据层：内容来自 js/data/view-data.js，绝不读写 IndexedDB / localStorage。
   对外保持与可编辑版相同的接口，让 slides / overlay / hud 不必分叉。 */
window.XMAS = window.XMAS || {};
(function () {
  'use strict';
  const V = window.XMAS.VIEW || {};
  const prefs = {};

  const Store = {
    /* 传给界面显示的状态：固定内容，没有持久化 */
    get mode() {
      return 'fixed';
    },
    get persistent() {
      return false;
    },

    async init() {
      return 'fixed';
    },

    async get(k) {
      return k === 'greeting' ? V.greeting : undefined;
    },
    /* 写入一律丢弃：只读版不产生任何本机数据 */
    async set() {
      return false;
    },
    async del() {
      return false;
    },
    async all() {
      return {};
    },

    async getPhoto(slotId) {
      const src = V.photos && V.photos[slotId];
      return src ? { dataUrl: src } : undefined;
    },
    async setPhoto() {
      return false;
    },
    async removePhoto() {
      return false;
    },

    async getGreeting() {
      return V.greeting;
    },
    async setGreeting() {
      return false;
    },

    /* 音乐/音效开关只在本次打开期间生效，刷新回默认开启 */
    async getPrefs() {
      return Object.assign({}, prefs);
    },
    async setPrefs(data) {
      Object.assign(prefs, data || {});
      return true;
    },

    async patchCaption() {
      return false;
    },
    async getCaption(slotId) {
      return (V.captions && V.captions[slotId]) || '';
    },
    async removeCaption() {
      return false;
    }
  };

  window.XMAS.Store = Store;
})();

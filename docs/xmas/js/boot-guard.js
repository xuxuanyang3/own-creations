/* 启动自检（必须在业务脚本之前同步加载）。
   脚本缺失、早期抛错、或 8 秒内没有完成启动时，把原因直接贴在页面上，
   避免用户只看到一片空白、无从排查。 */
(function () {
  'use strict';
  var shown = 0;

  function box() {
    var d = document.getElementById('bootError');
    if (d) return d;
    d = document.createElement('div');
    d.id = 'bootError';
    d.style.cssText =
      'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#3a0d12;' +
      'color:#ffdede;font:12px/1.6 "Segoe UI",-apple-system,sans-serif;padding:10px 14px;' +
      'white-space:pre-wrap;max-height:46vh;overflow:auto;border-top:1px solid #7a2a33';
    (document.body || document.documentElement).appendChild(d);
    var t = document.createElement('div');
    t.style.cssText = 'font-weight:600;margin-bottom:4px';
    t.textContent = '页面启动失败（请把下面这段文字发给开发者）';
    d.appendChild(t);
    return d;
  }

  function report(msg) {
    if (shown >= 4) return;
    shown += 1;
    var line = document.createElement('div');
    line.textContent = msg;
    box().appendChild(line);
  }
  window.__reportBootError = report;

  window.addEventListener(
    'error',
    function (e) {
      if (e.target && e.target !== window && e.target.nodeType === 1) {
        report('资源加载失败：' + (e.target.src || e.target.href || e.target.tagName));
        return;
      }
      report('脚本错误：' + (e.message || '未知') + (e.filename ? ' @ ' + e.filename + ':' + e.lineno : ''));
    },
    true
  );

  window.addEventListener('unhandledrejection', function (e) {
    report('Promise 异常：' + ((e.reason && (e.reason.message || e.reason)) || '未知'));
  });

  /* 两级阈值：8 秒只看「脚本是否装起来了」，20 秒才看「画面是否真的渲染」。
     软件渲染 / 低端显卡首帧可能要 8~10 秒，用单一阈值会误报。 */
  window.setTimeout(function () {
    if (!window.XMAS || !window.XMAS.Slides) {
      report(
        '8 秒内脚本没有装起来：可能是浏览器过旧、JavaScript 被禁用、文件没有拷贝完整，或脚本被旧缓存拦住。UA：' +
          navigator.userAgent
      );
    }
  }, 8000);

  window.setTimeout(function () {
    // 3D 版首帧渲染后置 __xmasReady；静态版 boot 成功置 XMAS.staticReady
    var shots = window.__xmasReady || (window.XMAS && window.XMAS.staticReady);
    if (!shots) {
      report(
        '20 秒内画面仍未渲染：可能是显卡/WebGL 不可用、浏览器标签页被挂起，或初始化过程被中断。UA：' +
          navigator.userAgent
      );
    }
  }, 20000);
})();

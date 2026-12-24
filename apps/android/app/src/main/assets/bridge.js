// MaControl Android shell bridge, contract: docs/android-shell-spec.md, skill webview-shell.
// Static asset: no per-launch value is built into it (the app version comes from the user agent).
(function () {
  'use strict';
  if (window.top !== window) return; // main frame only
  if (window.MaControl && window.MaControl.WebApp) return; // idempotent (late inject)
  var raw = window.__mcBridge; // private: kept in this closure, the origin and main-frame checks are native
  if (!raw || typeof raw.postMessage !== 'function') return;

  var pending = new Map();
  var listeners = new Map();
  var seq = 0;

  raw.onmessage = function (e) {
    var msg;
    try { msg = JSON.parse(e.data); } catch (_) { return; }
    if (msg && msg.event) {
      var set = listeners.get(msg.event);
      if (set) set.forEach(function (cb) { try { cb(msg.payload); } catch (_) {} });
      return;
    }
    if (!msg || !pending.has(msg.id)) return;
    var p = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.ok) p.resolve(msg.result); else p.reject(new Error(String(msg.error || 'error')));
  };

  function call(method, args) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending.set(id, { resolve: resolve, reject: reject });
      raw.postMessage(JSON.stringify({ id: id, method: method, args: args || [] }));
    });
  }

  var m = /MaControlAndroid\/(\S+)/.exec(navigator.userAgent);

  var app = {
    platform: 'android',
    host: 'android',
    version: '1',
    appVersion: m ? m[1] : '',
    ready: function () { call('ready', []).catch(function () {}); },
    openLink: function (url) { return call('openLink', [String(url)]); },
    close: function () { return call('close', []); },
    plugins: function () { return call('plugins', []); },
    onEvent: function (name, cb) {
      if (typeof cb !== 'function') return;
      var set = listeners.get(name);
      if (!set) { set = new Set(); listeners.set(name, set); }
      set.add(cb);
    },
    offEvent: function (name, cb) {
      var set = listeners.get(name);
      if (set) set.delete(cb);
    }
  };

  window.MaControl = Object.freeze({ WebApp: Object.freeze(app) });
})();

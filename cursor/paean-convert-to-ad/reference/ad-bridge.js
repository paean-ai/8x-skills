/* Interactive ad bridge layer — provides a unified "exit to store" entry point inside the ad container.
 * Each ad network has a different API, so all of them are probed defensively here; whichever one is hit gets used.
 * This file does not depend on the game's internal implementation; it only attaches a global AdBridge. */
(function (w, d) {
  'use strict';
  var fired = false;

  /* ── Language: ad creatives use English uniformly ──
   * This must run inside <head>, before any game module: the i18n module reads the stored/device language at import time.
   * Works obtain the value in different ways: some read navigator.language, some read a storage key.
   * Here every key listed in the config is preset to the target language, and documentElement.lang is pinned. */
  (function forceLang() {
    var L = w.AD_LANG;
    if (!L || !L.lang) return;
    try { d.documentElement.lang = L.lang; } catch (e) {}
    for (var i = 0; i < (L.storageKeys || []).length; i++) {
      var k = L.storageKeys[i];
      try {
        if (typeof k === 'string') localStorage.setItem(k, L.lang);
        else if (k && k.key) {                       // JSON form: { key:'x.settings', field:'lang' }
          var cur = {};
          try { cur = JSON.parse(localStorage.getItem(k.key) || '{}') || {}; } catch (e2) { cur = {}; }
          cur[k.field || 'lang'] = L.lang;
          localStorage.setItem(k.key, JSON.stringify(cur));
        }
      } catch (e3) {}
    }
  })();

  function storeUrl() {
    return (w.AD_STORE_URL) || 'https://play.google.com/store/apps/details?id=gg.x8.app';
  }

  /** Unified CTA: sends the user to the store. Defensive probing across multiple networks, fires only once. */
  function exit(reason) {
    if (fired) return;
    var url = storeUrl();
    // The lock is only applied after confirming that an exit channel has actually taken over; otherwise the user is allowed to click again.
    // (Setting fired early would make the whole CTA fail if window.open gets blocked)
    function done() { fired = true; try { if (w.AdBridge.onExit) w.AdBridge.onExit(reason || 'cta'); } catch (e) {} }
    // 1) MRAID (most playable ad containers, including Google App campaign playables)
    try { if (w.mraid && typeof w.mraid.open === 'function') { w.mraid.open(url); done(); return; } } catch (e) {}
    // 2) Google Display / Studio ExitApi
    try { if (w.ExitApi && typeof w.ExitApi.exit === 'function') { w.ExitApi.exit(); done(); return; } } catch (e) {}
    // 3) Meta Playable (convenient for reusing the same creative on FB/IG)
    try { if (w.FbPlayableAd && typeof w.FbPlayableAd.onCTAClick === 'function') { w.FbPlayableAd.onCTAClick(); done(); return; } } catch (e) {}
    // 4) Traditional clickTag
    try { if (typeof w.clickTag === 'string' && w.clickTag) { if (w.open(w.clickTag, '_blank')) { done(); return; } } } catch (e) {}
    // 5) Fallback: if blocked, no lock is applied and the user can click again
    try { if (w.open(url, '_blank')) done(); } catch (e) {}
  }

  /** Container ready (MRAID has a loading → default lifecycle). */
  function whenReady(cb) {
    try {
      if (w.mraid && typeof w.mraid.getState === 'function') {
        if (w.mraid.getState() === 'loading') { w.mraid.addEventListener('ready', cb); return; }
      }
    } catch (e) {}
    cb();
  }

  // The starting point of the playtime clock. Defaults to page mount, but the director layer should call markPlayStart() when it enters a genuinely playable state.
  // Override it — otherwise slow loading, watching the demo first, or being blocked by a panel will all eat into the user's playtime.
  var playStart = 0;
  function markPlayStart() { playStart = Date.now(); try { if (w.AdBridge.onPlayStart) w.AdBridge.onPlayStart(); } catch (e) {} }
  function playElapsed() { return playStart ? Date.now() - playStart : 0; }

  w.AdBridge = { exit: exit, whenReady: whenReady, storeUrl: storeUrl, onExit: null,
                 markPlayStart: markPlayStart, playElapsed: playElapsed, onPlayStart: null,
                 hasPlayStarted: function () { return !!playStart; } };

  // Disable gestures in the ad container that could trigger system UI.
  d.addEventListener('contextmenu', function (e) { e.preventDefault(); }, { passive: false });
  d.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
})(window, document);

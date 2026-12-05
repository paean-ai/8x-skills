/* Ad-state UI: persistent CTA, end card when time is up. Zero coupling with game logic; it only reads time and calls AdBridge. */
(function (w, d) {
  'use strict';
  var CFG = w.AD_CONFIG || {};
  var PLAY_MS = CFG.playMs || 30000;      // How long play is allowed before the end card is forced.
  var CTA_TEXT = CFG.ctaText || 'Play Free';
  var END_TITLE = CFG.endTitle || 'Keep playing in 8x';
  var END_SUB = CFG.endSub || 'Thousands of playable AI mini-apps. Free, no sign-up.';
  // Automatically skip pre-panels such as opening storylines. Playable ads must reach the core gameplay within a few seconds.
  // Configure as a selector array; click on the first match. Keep observing the DOM, active for at most AUTOSKIP_MS milliseconds.
  var AUTOSKIP = CFG.autoSkip || [];
  // 0 = no upper limit. One-off panels may appear late due to slow loading; stopping polling too early would leave the user stuck in a panel.
  var AUTOSKIP_MS = CFG.autoSkipMs != null ? CFG.autoSkipMs : 0;

  function el(tag, attrs, html) {
    var n = d.createElement(tag);
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }

  /** Hide controls such as language switching that only cause trouble inside an ad. */
  function hideChrome() {
    var sels = (w.AD_LANG && w.AD_LANG.hideSelectors) || [];
    for (var i = 0; i < sels.length; i++) {
      try { d.querySelectorAll(sels[i]).forEach(function (n) { n.style.display = 'none'; }); } catch (e) {}
    }
  }

  function mount() {
    hideChrome();
    // Works without a director layer (pure DOM skipping) won't call markPlayStart,
    // so it degrades to timing from mount, instead of waiting for the 20-second fallback before starting.
    try {
      if (!w.AD_DIRECTOR && w.AdBridge && !w.AdBridge.hasPlayStarted()) w.AdBridge.markPlayStart();
    } catch (e) {}
    w.setInterval(hideChrome, 800);   // Panels may mount late.
    var cta = el('button', { id: 'ad-cta', type: 'button' }, CTA_TEXT);
    cta.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); w.AdBridge.exit('cta'); });
    d.body.appendChild(cta);

    var end = el('div', { id: 'ad-end' });
    end.appendChild(el('div', { class: 'ad-end-title' }, END_TITLE));
    end.appendChild(el('div', { class: 'ad-end-sub' }, END_SUB));
    var btn = el('button', { class: 'ad-end-btn', type: 'button' }, CTA_TEXT);
    btn.addEventListener('click', function (e) { e.preventDefault(); w.AdBridge.exit('endcard'); });
    end.appendChild(btn);
    d.body.appendChild(end);

    // The end card is timed from "genuinely playable", not from page mount. The director layer calls AdBridge.markPlayStart().
    // Marks the starting point; works without a director layer degrade to timing from mount.
    if (PLAY_MS > 0) startEndTimer(end);
    if (AUTOSKIP.length) startAutoSkip();
  }

  /** End-card timer: the clock starts only after the truly playable state appears. */
  function startEndTimer(end) {
    var B = w.AdBridge;
    function arm() { w.setTimeout(function () { end.classList.add('show'); }, PLAY_MS); }
    if (!B || typeof B.hasPlayStarted !== 'function') { arm(); return; }
    if (B.hasPlayStarted()) { arm(); return; }
    var t0 = Date.now();
    var iv = w.setInterval(function () {
      if (B.hasPlayStarted()) { w.clearInterval(iv); arm(); }
      else if (Date.now() - t0 > 20000) { w.clearInterval(iv); arm(); }   // Fallback, to avoid never finishing
    }, 200);
  }

  /** Repeatedly scan the configured selectors and click, until timeout (AUTOSKIP_MS=0 means no limit). Tolerant of DOM structure changes. */
  function startAutoSkip() {
    var t0 = Date.now(), seen = 0;
    function sweep() {
      for (var i = 0; i < AUTOSKIP.length; i++) {
        var n = null;
        try { n = d.querySelector(AUTOSKIP[i]); } catch (e) { continue; }
        if (n && n.offsetParent !== null) {
          try { n.click(); seen++; } catch (e) {}
        }
      }
    }
    var iv = w.setInterval(function () {
      sweep();
      if (AUTOSKIP_MS > 0 && Date.now() - t0 > AUTOSKIP_MS) w.clearInterval(iv);
    }, 250);
    sweep();
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { w.AdBridge.whenReady(mount); });
  else w.AdBridge.whenReady(mount);
})(window, document);

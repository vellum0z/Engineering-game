/*
 * Juice: the little celebrations and shakes that make a result feel like
 * one. Pure DOM + CSS (styles/juice.css); every effect is skipped or
 * toned down under the "Reduce motion" setting.
 *
 *   SE.juice.starRow(n, max)        a row of ★ (filled) and ☆ (empty) spans
 *   SE.juice.jobDone(host, award)   "JOB DONE" stamp, stars popping in, sparks,
 *                                   a scrap counter; badges and rank-ups toast after
 *   SE.juice.fail(host, line)       a short shake and a red edge flash
 *   SE.juice.badges(list)           a toast per new badge
 *   SE.juice.pulse(node)            a quick bump to draw the eye
 */
(function (SE) {
  'use strict';
  function el(t, a, c) { return SE.ui.el(t, a, c); }
  function calm() { return document.documentElement.classList.contains('reduced-motion'); }
  function play(n, o) { if (SE.audio && SE.audio.play) SE.audio.play(n, o); }

  function starRow(n, max, cls) {
    max = max || 3;
    var row = el('span', { class: 'stars ' + (cls || ''), 'aria-label': n + ' of ' + max + ' stars', role: 'img' });
    for (var i = 0; i < max; i++) row.appendChild(el('span', { class: 'star' + (i < n ? ' on' : ''), text: i < n ? '★' : '☆' }));
    return row;
  }

  function sparks(host, n, colors) {
    if (calm()) return;
    var box = el('div', { class: 'jc-sparks', 'aria-hidden': 'true' });
    colors = colors || ['#e6b422', '#f08a3c', '#fff1c2', '#7fd18b'];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 180;
      var s = el('i', { style: { background: colors[i % colors.length], '--dx': Math.cos(a) * d + 'px', '--dy': (Math.sin(a) * d - 60) + 'px', '--r': (Math.random() * 720 - 360) + 'deg', animationDelay: (Math.random() * 0.12) + 's' } });
      box.appendChild(s);
    }
    host.appendChild(box);
    setTimeout(function () { box.remove(); }, 1600);
  }

  function countUp(node, to, ms) {
    if (calm() || !to) { node.textContent = '+' + to; return; }
    var t0 = null;
    function f(ts) { if (t0 == null) t0 = ts; var k = Math.min(1, (ts - t0) / ms); node.textContent = '+' + Math.round(to * k); if (k < 1) requestAnimationFrame(f); }
    requestAnimationFrame(f);
  }

  /*
   * award: { stars, before, gained, scrap, badges, rankUp }
   * opts: { title: 'JOB DONE', flair: ['First try!'], onClose }
   */
  function jobDone(host, award, opts) {
    opts = opts || {};
    if (!host) return;
    var old = host.querySelector('.jc-done'); if (old) old.remove();
    var row = starRow(0, 3, 'big');
    var scrap = el('span', { class: 'jc-scrap-n', text: '+0' });
    var box = el('div', { class: 'jc-done', role: 'status' }, [
      el('div', { class: 'jc-stamp', text: opts.title || 'JOB DONE' }),
      row,
      (opts.flair || []).length ? el('div', { class: 'jc-flair' }, opts.flair.map(function (f) { return el('span', { text: f }); })) : null,
      award.gained ? el('div', { class: 'jc-scrap' }, [el('span', { text: '⚙ ' }), scrap, el('span', { text: ' scrap' })]) : (award.stars < 3 ? el('div', { class: 'jc-scrap muted', text: 'Run it again for more ★' }) : null)
    ]);
    host.appendChild(box);
    var close = function () { if (!box.parentNode) return; box.classList.add('out'); setTimeout(function () { box.remove(); }, 300); if (opts.onClose) opts.onClose(); };
    box.addEventListener('click', close);
    play('stamp', { volume: 0.7 });
    sparks(host, 28);
    var stars = row.children;
    for (var i = 0; i < award.stars; i++) (function (k) {
      setTimeout(function () {
        stars[k].classList.add('on', 'pop'); stars[k].textContent = '★';
        play('beep', { pitch: 1 + k * 0.25, volume: 0.6 });
      }, calm() ? 0 : 350 + k * 260);
    })(i);
    if (award.gained) setTimeout(function () { countUp(scrap, award.scrap, 600); }, calm() ? 0 : 400 + award.stars * 260);
    var linger = calm() ? 1800 : 2600 + award.stars * 200;
    setTimeout(close, linger);
    setTimeout(function () {
      badgesToast(award.badges || []);
      if (award.rankUp) { SE.ui.toast(award.rankUp.icon + ' **Rank up: ' + award.rankUp.name + '!** Kettle Hollow trusts you with more.', 'good rank', 5200); play('unlock'); }
      if (SE.game && SE.game.refreshTopbar) { SE.game.refreshTopbar(); var chip = document.querySelector('.star-chip'); if (chip) pulse(chip); }
    }, calm() ? 200 : 900 + award.stars * 260);
    return box;
  }

  // New badges: one toast for all of them, so they never pile up.
  function badgesToast(list) {
    list = list || [];
    if (!list.length) return;
    var msg = list.length === 1 ? list[0].icon + ' **Badge: ' + list[0].name + '.** ' + list[0].text
      : '🏅 **' + list.length + ' new badges:** ' + list.map(function (b) { return b.icon + ' ' + b.name; }).join(', ');
    SE.ui.toast(msg, 'good badge', 4200);
    play('unlock', { volume: 0.6 });
  }

  function fail(host, line) {
    if (!host) return;
    host.classList.remove('jc-shake'); void host.offsetWidth;
    if (!calm()) host.classList.add('jc-shake');
    var old = host.querySelector('.jc-miss'); if (old) old.remove();
    if (line) {
      var m = el('div', { class: 'jc-miss', role: 'status', text: line });
      host.appendChild(m);
      setTimeout(function () { m.classList.add('out'); setTimeout(function () { m.remove(); }, 300); }, 2600);
    }
    setTimeout(function () { host.classList.remove('jc-shake'); }, 500);
  }

  function pulse(node) {
    if (!node || calm()) return;
    node.classList.remove('jc-pulse'); void node.offsetWidth; node.classList.add('jc-pulse');
  }

  // Short, friendly lines for a miss, picked by how many misses in a row.
  var MISS = ['Not yet. Tweak it and run again.', 'Close one. Check the numbers.', 'The sim says no. One more go?', 'Try the Hint button if you\'re stuck.'];
  function missLine(n) { return MISS[Math.min(MISS.length - 1, Math.max(0, (n || 1) - 1))]; }

  SE.juice = { starRow: starRow, jobDone: jobDone, fail: fail, badges: badgesToast, pulse: pulse, sparks: sparks, missLine: missLine };
})(globalThis.SE);

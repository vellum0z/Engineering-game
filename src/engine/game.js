/*
 * Game shell: screens, navigation, top bar, keyboard shortcuts, settings
 * and save management. One save covers the whole game.
 *
 * Screens: title · map (acts) · act (a chapter's hub) · level (handheld) ·
 * project (manual) · sandbox · settings
 */
(function (SE) {
  'use strict';
  var el, md, inline, btn;

  // Kettle Hollow, drawn with more of it rebuilt as f (0..1) grows.
  function drawHollow(ctx, w, h, t, f) {
    var D = SE.draw, gy = h - 34;
    D.backdrop(ctx, w, h, t);
    D.ground(ctx, w, gy, 34);
    var at = function (k) { return f >= k; };
    var x0 = w * 0.08, span = w * 0.84;
    // the dead thin out as the walls go up
    var nz = Math.max(0, Math.round(6 * (1 - f)));
    for (var i = 0; i < nz; i++) D.zombie(ctx, ((i * 151 + t * 7) % (w * 0.3)) + w * 0.7 * (i % 2), gy, 34 + (i % 3) * 4, t, i + 3);
    ctx.save();
    // shed 1 (always), shed 2, workshop
    function shed(x, wd, ht, lit) {
      ctx.fillStyle = '#3c2a22'; ctx.fillRect(x, gy - ht, wd, ht);
      ctx.fillStyle = '#5a3a2c'; ctx.beginPath(); ctx.moveTo(x - 6, gy - ht); ctx.lineTo(x + wd / 2, gy - ht - 18); ctx.lineTo(x + wd + 6, gy - ht); ctx.fill();
      ctx.fillStyle = lit ? 'rgba(255,200,90,' + (0.75 + 0.2 * Math.sin(t * 3 + x)) + ')' : '#1d1612';
      ctx.fillRect(x + wd * 0.2, gy - ht * 0.7, wd * 0.18, ht * 0.25); ctx.fillRect(x + wd * 0.62, gy - ht * 0.7, wd * 0.18, ht * 0.25);
      ctx.fillStyle = '#241913'; ctx.fillRect(x + wd * 0.42, gy - ht * 0.45, wd * 0.16, ht * 0.45);
    }
    shed(x0 + span * 0.05, 70, 46, at(0.7));
    if (at(0.1)) shed(x0 + span * 0.22, 84, 56, at(0.7));
    if (at(0.5)) shed(x0 + span * 0.62, 96, 64, at(0.7));
    // crane
    if (at(0.25)) {
      var cx = x0 + span * 0.45, top = gy - 130;
      ctx.fillStyle = '#e6b422'; ctx.fillRect(cx - 4, top, 8, 130); ctx.fillRect(cx - 70, top - 4, 110, 7);
      ctx.strokeStyle = '#c99a17'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx, top - 20); ctx.lineTo(cx - 70, top); ctx.moveTo(cx, top - 20); ctx.lineTo(cx + 40, top); ctx.stroke();
      ctx.fillRect(cx - 3, top - 22, 6, 20);
      var hy = top + 40 + Math.sin(t * 0.8) * 14;
      ctx.strokeStyle = '#aaa'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 55, top + 3); ctx.lineTo(cx - 55, hy); ctx.stroke();
      D.crate(ctx, cx - 68, hy + 24, 26, 22, {});
    }
    // water tower restored
    if (at(0.4)) {
      var wx = x0 + span * 0.86;
      ctx.fillStyle = '#4c6a7a'; ctx.fillRect(wx - 18, gy - 96, 36, 26);
      ctx.fillStyle = '#2b3b44'; ctx.fillRect(wx - 16, gy - 70, 3, 70); ctx.fillRect(wx + 13, gy - 70, 3, 70);
    }
    // wind turbine
    if (at(0.55)) {
      var tx = x0 + span * 0.97, ty = gy - 110;
      ctx.fillStyle = '#ccc'; ctx.fillRect(tx - 2, ty, 4, 110);
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(t * 1.6);
      for (var k = 0; k < 3; k++) { ctx.rotate(Math.PI * 2 / 3); ctx.fillRect(-2, 0, 4, 34); }
      ctx.restore();
    }
    // the wall: grows from the left as stars come in
    ctx.restore();
    var fw = Math.max(60, span * Math.min(1, 0.15 + f));
    D.fence(ctx, x0, gy, fw, 26);
    // people come back
    var np = 1 + Math.round(f * 6);
    for (var j = 0; j < np; j++) D.survivor(ctx, x0 + 30 + j * (span * 0.11) + Math.sin(t * 0.6 + j) * 6, gy, 26, t, ['#2f3a44', '#4a3b2a', '#304a3a'][j % 3]);
    // string lights and a flag at the top
    if (at(0.7)) {
      for (var q = 0; q < 24; q++) { var lx = x0 + q * span / 23, ly = gy - 70 + Math.sin(q / 23 * Math.PI) * -18; ctx.fillStyle = 'rgba(255,214,120,' + (0.55 + 0.4 * Math.sin(t * 4 + q)) + ')'; ctx.beginPath(); ctx.arc(lx, ly, 2.2, 0, Math.PI * 2); ctx.fill(); }
    }
    if (at(0.9)) {
      var fx = x0 + span * 0.3, fy = gy - 150;
      ctx.fillStyle = '#ddd'; ctx.fillRect(fx, fy, 3, 96);
      ctx.fillStyle = '#d0623a'; ctx.beginPath(); ctx.moveTo(fx + 3, fy); ctx.quadraticCurveTo(fx + 20, fy + 4 + Math.sin(t * 3) * 3, fx + 36, fy + 2); ctx.lineTo(fx + 36, fy + 20); ctx.quadraticCurveTo(fx + 20, fy + 22 + Math.sin(t * 3) * 3, fx + 3, fy + 18); ctx.fill();
    }
  }

  var game = {
    save: null,
    persisted: false,
    screen: null,
    active: null,

    boot: function (root) {
      el = SE.ui.el; md = SE.ui.md; inline = SE.ui.inline; btn = SE.ui.button;
      var L = SE.save.load();
      this.save = L.save;
      this.persisted = L.persisted;
      if (L.error) setTimeout(function () { SE.ui.toast('Your saved game could not be read, so a backup copy was kept and a new game started. (' + L.error + ')', 'warn', 8000); }, 500);
      this.root = root;
      this.applySettings();
      this.topbar = el('header', { class: 'topbar' });
      this.main = el('main', { class: 'main' });
      root.appendChild(this.topbar);
      root.appendChild(this.main);
      this.bindKeys();
      var unlock = function () { SE.audio.unlock && SE.audio.unlock(); if (game.save.settings.sound) SE.audio.ambient && SE.audio.ambient(true); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
      window.addEventListener('pointerdown', unlock);
      window.addEventListener('keydown', unlock);
      var self = this;
      setInterval(function () { self.persist(); }, 30000);
      window.addEventListener('beforeunload', function () { self.persist(); });
      var start = this.routeFromHash();
      this.show(start.screen, start.args);
    },

    routeFromHash: function () {
      var h = (location.hash || '').replace(/^#\/?/, '').split('/');
      if (h[0] === 'level' && h[1] && h[2]) return { screen: 'level', args: { chapter: h[1], id: h[2] } };
      if (h[0] === 'project' && h[1] && h[2]) return { screen: 'project', args: { chapter: h[1], id: h[2] } };
      if (h[0] === 'act' && h[1]) return { screen: 'act', args: { chapter: h[1] } };
      if (h[0] === 'map') return { screen: 'map', args: {} };
      return { screen: 'title', args: {} };
    },

    persist: function () { if (this.save) SE.save.store(this.save); },

    applySettings: function () {
      var s = this.save.settings;
      SE.audio.setEnabled(!!s.sound);
      SE.audio.setVolume(s.volume == null ? 0.6 : s.volume);
      SE.audio.setMusic && SE.audio.setMusic(s.music !== false);
      document.documentElement.style.setProperty('--text-scale', String(s.textSize || 1));
      document.documentElement.classList.toggle('reduced-motion', !!s.reducedMotion);
    },

    show: function (screen, args) {
      args = args || {};
      if (this.active && this.active.unmount) this.active.unmount();
      this.active = null;
      this.screen = screen;
      SE.ui.clear(this.main);
      this.main.className = 'main scr-' + screen;
      var hash = { title: '', map: 'map', act: 'act/' + args.chapter, level: 'level/' + args.chapter + '/' + args.id, project: 'project/' + args.chapter + '/' + args.id, sandbox: 'sandbox', settings: 'settings' }[screen];
      try { history.replaceState(null, '', hash ? '#/' + hash : location.pathname); } catch (e) { /* file:// may refuse */ }
      this.args = args;
      this['screen_' + screen](args);
      this.refreshTopbar();
      window.scrollTo(0, 0);
    },

    refreshTopbar: function () {
      var self = this;
      SE.ui.clear(this.topbar);
      var ch = this.args && this.args.chapter ? SE.content.chapter(this.args.chapter) : null;
      var locked = this.active && this.active.p && this.active.p.lockedTools;
      this.topbar.appendChild(el('button', { class: 'brand', title: 'Title screen', onclick: function () { self.show('title'); } }, [el('span', { class: 'brand-mark', text: 'SE' }), el('span', { class: 'brand-name', text: 'Salvage Engineer' })]));
      var crumbs = el('nav', { class: 'crumbs', 'aria-label': 'Location' });
      if (ch && (this.screen === 'level' || this.screen === 'project' || this.screen === 'sandbox')) crumbs.appendChild(el('a', { href: '#/act/' + ch.id, onclick: function (e) { e.preventDefault(); self.show('act', { chapter: ch.id }); }, text: '◂ ' + ch.region }));
      else if (this.screen !== 'title' && this.screen !== 'map') crumbs.appendChild(el('a', { href: '#/map', onclick: function (e) { e.preventDefault(); self.show('map'); }, text: '◂ World' }));
      this.topbar.appendChild(crumbs);
      // Progress you can always see: stars and settlement rank.
      if (SE.rewards && this.screen !== 'title') {
        var tot = SE.rewards.totalStars(this.save), rk = SE.rewards.rank(tot.got, tot.max);
        this.topbar.appendChild(el('button', { class: 'star-chip', title: rk.name + (rk.next ? ' · ' + rk.next.need + ' more ★ to ' + rk.next.name : '') + '. Badges: ' + SE.rewards.badges(this.save).length, onclick: function () { self.progressModal(); } }, [
          el('span', { class: 'sc-rank', text: rk.icon + ' ' + rk.name }),
          el('span', { class: 'sc-stars', text: '★ ' + tot.got }),
          el('span', { class: 'sc-scrap', text: '⚙ ' + tot.got * SE.rewards.SCRAP_PER_STAR })
        ]));
      }
      // One Tools button instead of six: the drawer lists them (shortcut keys still work).
      this.topbar.appendChild(el('button', { class: 'tool-btn tools-drawer-btn', title: 'Tools: formula sheet, calculator, converters (keys ' + SE.tools.TOOLS.map(function (t) { return t.key.toUpperCase(); }).join(' ') + ')', 'aria-label': 'Tools', onclick: function () { self.toolsModal(); } }, [el('span', { class: 'tool-icon', text: '🧰' }), el('span', { class: 'tool-name', text: 'Tools' })]));
      this.topbar.appendChild(el('button', { class: 'icon-btn', title: 'Sound on/off (M)', 'aria-label': 'Toggle sound', text: this.save.settings.sound ? '🔊' : '🔇', onclick: function () { self.toggleSound(); } }));
      this.topbar.appendChild(el('button', { class: 'icon-btn', title: 'Settings & saves', 'aria-label': 'Settings', text: '⚙', onclick: function () { self.settingsModal(); } }));
    },

    toggleSound: function () {
      this.save.settings.sound = !this.save.settings.sound;
      this.applySettings();
      if (this.save.settings.sound) { SE.audio.unlock && SE.audio.unlock(); SE.audio.ambient && SE.audio.ambient(true); }
      this.persist(); this.refreshTopbar();
    },

    bindKeys: function () {
      var self = this;
      document.addEventListener('keydown', function (e) {
        var tag = (e.target && e.target.tagName) || '';
        if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (document.querySelector('.modal-back')) return;
        var k = e.key.toLowerCase();
        if (k === 'm') { self.toggleSound(); return; }
        var t = SE.tools.TOOLS.filter(function (x) { return x.key === k; })[0];
        if (t) { e.preventDefault(); SE.tools.open(t.id, { locked: self.active && self.active.p && self.active.p.lockedTools }); }
      });
    },

    /* ------------------------------------------------------------ title */
    screen_title: function () {
      var self = this;
      var canvas = el('canvas', { class: 'title-canvas', 'aria-hidden': 'true' });
      var started = Object.keys(this.save.chapters).length > 0 || Object.keys(this.save.bests).length > 0;
      var box = el('div', { class: 'title-box' }, [
        el('div', { class: 'title-kicker', text: 'A survival-engineering game' }),
        el('h1', { class: 'title-logo' }, [el('span', { text: 'SALVAGE' }), el('span', { text: 'ENGINEER' })]),
        el('p', { class: 'title-tag', text: 'The world ended. Physics didn\'t. Rebuild the settlement with real engineering mechanics: get the maths wrong and the cable snaps.' }),
        el('div', { class: 'btn-col' }, [
          btn(started ? 'Continue ▸' : 'Start ▸', function () { self.show('map'); }, 'primary big'),
          btn('Import a save file', function () { self.importSave(); }, 'ghost'),
          btn('Settings', function () { self.settingsModal(); }, 'ghost'),
          SE.app && SE.app.canInstall() ? btn('📲 Install as an app', function () { SE.app.install(); }, 'ghost install-btn') : null
        ]),
        el('p', { class: 'title-foot', html: inline('Follows the topic order of Hibbeler\'s *Engineering Mechanics* (14th ed.) as a companion. Not affiliated with the author or publisher.') }),
        !this.persisted ? el('p', { class: 'warn small', text: 'Your browser is blocking storage, so export your save before closing the page.' }) : null
      ]);
      this.main.appendChild(el('div', { class: 'title-screen' }, [canvas, box]));
      var stage = new SE.Stage(canvas);
      stage.load({
        init: function () { this.t = 0; },
        step: function (dt) { this.t += dt; },
        draw: function (ctx, w, h, t) {
          SE.draw.backdrop(ctx, w, h, t);
          SE.draw.ground(ctx, w, h - 70, 70);
          SE.draw.fence(ctx, w * 0.05, h - 70, w * 0.9, 46);
          for (var i = 0; i < 7; i++) {
            var x = ((i * 137 + t * 9) % (w + 200)) - 100;
            SE.draw.zombie(ctx, x, h - 70, 46 + (i % 3) * 6, t, i + 1);
          }
          // crane silhouette
          ctx.fillStyle = 'rgba(15,11,9,0.92)';
          var cx = w * 0.82, gy = h - 70;
          ctx.fillRect(cx - 6, gy - 260, 12, 260);
          ctx.fillRect(cx - 160, gy - 262, 220, 10);
          ctx.strokeStyle = 'rgba(15,11,9,0.92)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx - 140, gy - 252); ctx.lineTo(cx - 140, gy - 150 + Math.sin(t) * 6); ctx.stroke();
          SE.draw.crate(ctx, cx - 160, gy - 120 + Math.sin(t) * 6, 40, 32, {});
        }
      });
      this.active = { unmount: function () { stage.stop(); } };
    },

    /* -------------------------------------------------------------- map */
    screen_map: function () {
      var self = this;
      var wrap = el('div', { class: 'map-screen' }, [
        el('h1', { class: 'screen-title', text: 'The Wasteland' }),
        el('p', { class: 'muted', text: 'One region per chapter. Pick up where you left off.' })
      ]);
      var grid = el('div', { class: 'act-grid' });
      var list = SE.content.allChapters();
      var planned = SE.ACTS_PLANNED || [];
      planned.forEach(function (a) {
        var ch = SE.content.chapter(a.id);
        var built = ch && ch.levels.length > 0;
        var st = self.save.chapters[a.id];
        var cs = built ? SE.rewards.chapterStars(self.save, a.id) : { got: 0, max: 0 };
        var m = cs.max ? Math.round(100 * cs.got / cs.max) : 0;
        var card = el('button', { class: 'act-card' + (built ? '' : ' locked'), disabled: !built, onclick: function () { self.show('act', { chapter: a.id }); } }, [
          el('div', { class: 'act-num', text: 'Act ' + a.act }),
          el('div', { class: 'act-region', text: a.region }),
          el('div', { class: 'act-topic', text: 'Ch. ' + a.number + ' · ' + a.title }),
          built ? el('div', { class: 'meter' }, [el('span', { style: { width: m + '%' } })]) : el('div', { class: 'act-soon', text: 'Under construction' }),
          built ? el('div', { class: 'act-mastery', text: '★ ' + cs.got + ' / ' + cs.max }) : null
        ]);
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
      this.main.appendChild(wrap);
    },

    /* -------------------------------------------------------------- act */
    // A chapter is a trail of stops. One big button goes to the next one;
    // every stop stays open to play or replay. Kettle Hollow rebuilds in
    // the picture at the top as the chapter's stars come in.
    screen_act: function (args) {
      var self = this, R = SE.rewards;
      var ch = SE.content.chapter(args.chapter);
      if (!ch) return this.show('map');
      var trail = R.trail(ch.id), next = R.nextStop(this.save, ch.id);
      var cs = R.chapterStars(this.save, ch.id);
      var frac = cs.max ? cs.got / cs.max : 0;
      var canvas = el('canvas', { class: 'hollow-canvas', 'aria-label': 'Kettle Hollow: the settlement rebuilds as you earn stars' });
      var hero = el('div', { class: 'hollow' }, [canvas, el('div', { class: 'hollow-over' }, [
        el('div', { class: 'act-num', text: 'Act ' + ch.act + ' · Chapter ' + ch.number + ' · ' + ch.title }),
        el('h1', { class: 'screen-title', text: ch.region }),
        el('div', { class: 'hollow-stars' }, [el('span', { class: 'hs-n', text: '★ ' + cs.got + ' / ' + cs.max }), el('span', { class: 'muted small', text: Math.round(frac * 100) + '% rebuilt' })]),
        el('div', { class: 'meter' }, [el('span', { style: { width: Math.round(frac * 100) + '%' } })])
      ])]);
      var go = next || trail.filter(function (t) { return R.starsFor(self.save, t.tasks).got < t.tasks.length * 3; })[0] || trail[0];
      var goPitch = go && (go.ref.pitch || go.ref.subtitle || '');
      var cta = el('div', { class: 'next-card' }, [
        el('div', { class: 'next-kicker', text: next ? (go.kind === 'project' ? 'Next · Boss job' : 'Next job') : 'Act complete · go for ★★★' }),
        el('div', { class: 'next-title', text: go.id + ' · ' + go.ref.title }),
        goPitch ? el('div', { class: 'next-pitch', html: inline(String(goPitch).split(/(?<=[.!?])\s/)[0]) }) : null,
        btn((next ? 'Play ▸' : 'Replay ▸'), function () { self.openStop(ch.id, go); }, 'primary big next-go')
      ]);
      var path = el('ol', { class: 'trail' });
      var bossShown = false;
      trail.forEach(function (t, i) {
        if (t.kind === 'project' && !bossShown) { bossShown = true; path.appendChild(el('li', { class: 'trail-sep', text: 'Boss jobs · no hand-holding, full parts library' })); }
        var done = R.stopDone(self.save, ch.id, t), st = R.starsFor(self.save, t.tasks);
        var isNext = next && next.id === t.id;
        path.appendChild(el('li', { class: 'stop' + (done ? ' done' : '') + (isNext ? ' next' : '') + (t.kind === 'project' ? ' boss' : '') + (i % 2 ? ' right' : ' left') }, [
          el('button', { class: 'stop-btn', onclick: function () { self.openStop(ch.id, t); }, title: t.ref.subtitle || '' }, [
            el('span', { class: 'stop-dot', text: done ? '✔' : (t.kind === 'project' ? '🏗' : String(i + 1)) }),
            el('span', { class: 'stop-text' }, [el('span', { class: 'stop-title', text: t.ref.title }), el('span', { class: 'stop-sub', text: t.id + (t.ref.subtitle ? ' · ' + t.ref.subtitle : '') })]),
            t.tasks.length <= 2 ? SE.juice.starRow(st.got, st.max, 'small') : el('span', { class: 'stop-count' + (st.got ? ' on' : ''), text: '★ ' + st.got + '/' + st.max })
          ])
        ]));
      });
      var extras = el('div', { class: 'act-extras' }, [
        ch.intro ? el('details', { class: 'act-col' }, [el('summary', { text: '📖 The story so far' }), el('div', { class: 'step-body', html: md(ch.intro) })]) : null,
        ch.sandboxes && ch.sandboxes.length ? el('details', { class: 'act-col sandbox-list' }, [el('summary', { text: '🧪 Free yards (' + ch.sandboxes.length + ')' }),
          el('div', { class: 'btn-row wrap' }, ch.sandboxes.map(function (sb) { return btn(sb.title, function () { self.show('sandbox', { chapter: ch.id, id: sb.id }); }, 'secondary'); }))]) : null
      ]);
      this.main.appendChild(el('div', { class: 'act-screen trail-screen' }, [hero, cta, path, extras]));
      var stage = new SE.Stage(canvas);
      stage.load({ init: function () {}, step: function () {}, draw: function (ctx, w, h, t) { drawHollow(ctx, w, h, t, frac); } });
      this.active = { unmount: function () { stage.stop(); } };
    },

    screen_level: function (args) {
      var ch = SE.content.chapter(args.chapter);
      var lv = ch && ch.levelMap[args.id];
      if (!lv) return this.show('act', { chapter: args.chapter });
      var r = new SE.Runner(lv);
      this.active = r;
      r.mount(this.main);
    },

    screen_project: function (args) {
      var ch = SE.content.chapter(args.chapter);
      var p = ch && ch.projectMap[args.id];
      if (!p) return this.show('act', { chapter: args.chapter });
      var m = new SE.Manual(p);
      this.active = m;
      m.mount(this.main);
    },

    screen_sandbox: function (args) {
      var ch = SE.content.chapter(args.chapter);
      var sb = ch && (ch.sandboxes || []).filter(function (s) { return s.id === args.id; })[0];
      if (!sb) return this.show('act', { chapter: args.chapter });
      var lv = { sandbox: true, id: sb.id, chapter: ch.id, title: sb.title, sections: sb.sections || [], intro: sb.text, scene: sb.scene, steps: [{ type: 'sandbox', text: sb.text, prompts: sb.prompts, controls: sb.controls, actions: sb.actions }] };
      var r = new SE.Runner(lv);
      this.active = r;
      r.mount(this.main);
      r.run(0);
    },

    toolsModal: function () {
      var self = this, locked = this.active && this.active.p && this.active.p.lockedTools;
      var body = el('div', { class: 'tools-grid' }, SE.tools.TOOLS.map(function (t) {
        var avail = SE.tools.available(self.save, t.id), isLocked = locked && locked.indexOf(t.id) >= 0;
        return el('button', { class: 'tool-tile' + (avail ? '' : ' unavailable') + (isLocked ? ' locked' : ''), onclick: function () { m.close(); SE.tools.open(t.id, { locked: locked }); } }, [
          el('span', { class: 'tool-icon', text: t.icon }), el('span', { class: 'tool-name', text: t.name }),
          el('span', { class: 'tool-key', text: avail ? (isLocked ? 'locked for this job' : 'key ' + t.key.toUpperCase()) : 'unlocks as you play' })
        ]);
      }));
      var m = SE.ui.modal({ title: '🧰 Tools', body: body, class: 'tools-modal' });
    },

    progressModal: function () {
      var R = SE.rewards, tot = R.totalStars(this.save), rk = R.rank(tot.got, tot.max), have = R.badges(this.save);
      var body = el('div', { class: 'progress-body' }, [
        el('div', { class: 'pg-rank' }, [el('div', { class: 'pg-rank-ico', text: rk.icon }), el('div', {}, [
          el('div', { class: 'pg-rank-name', text: rk.name }),
          el('div', { class: 'muted small', text: '★ ' + tot.got + ' of ' + tot.max + (rk.next ? ' · ' + rk.next.need + ' more to ' + rk.next.name : ' · top rank') })
        ])]),
        el('div', { class: 'meter' }, [el('span', { style: { width: (tot.max ? Math.round(100 * tot.got / tot.max) : 0) + '%' } })]),
        el('h3', { text: 'Badges ' + have.length + ' / ' + R.BADGES.length }),
        el('div', { class: 'badge-grid' }, R.BADGES.map(function (b) {
          var on = have.indexOf(b.id) >= 0;
          return el('div', { class: 'badge' + (on ? ' on' : ''), title: b.text }, [el('span', { class: 'badge-ico', text: on ? b.icon : '🔒' }), el('span', { class: 'badge-name', text: b.name }), el('span', { class: 'badge-text', text: b.text })]);
        }))
      ]);
      SE.ui.modal({ title: 'Your progress', body: body, class: 'progress-modal' });
    },

    // Open a stop on the trail (a level or a project).
    openStop: function (chId, stop) { this.show(stop.kind === 'project' ? 'project' : 'level', { chapter: chId, id: stop.id }); },
    // The stop after this one on the trail, or null at the end.
    stopAfter: function (chId, id) {
      var t = SE.rewards.trail(chId);
      for (var i = 0; i < t.length; i++) if (t[i].id === id) return t[i + 1] || null;
      return null;
    },

    /* --------------------------------------------------------- settings */
    settingsModal: function () {
      var self = this, s = this.save.settings;
      function row(label, input) { return el('label', { class: 'set-row' }, [el('span', { text: label }), input]); }
      var snd = el('input', { type: 'checkbox', checked: !!s.sound, onchange: function () { s.sound = snd.checked; self.applySettings(); if (s.sound) { SE.audio.unlock && SE.audio.unlock(); SE.audio.ambient && SE.audio.ambient(true); } self.persist(); self.refreshTopbar(); } });
      var mus = el('input', { type: 'checkbox', checked: s.music !== false, onchange: function () { s.music = mus.checked; self.applySettings(); if (s.music) { SE.audio.unlock && SE.audio.unlock(); SE.audio.ambient && SE.audio.ambient(true); } self.persist(); } });
      var vol = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.volume, oninput: function () { s.volume = Number(vol.value); self.applySettings(); self.persist(); } });
      var rm = el('input', { type: 'checkbox', checked: !!s.reducedMotion, onchange: function () { s.reducedMotion = rm.checked; self.applySettings(); self.persist(); } });
      var ts = el('input', { type: 'range', min: 0.9, max: 1.3, step: 0.05, value: s.textSize || 1, oninput: function () { s.textSize = Number(ts.value); self.applySettings(); self.persist(); } });
      var body = el('div', { class: 'settings' }, [
        row('Sound', snd), row('Music', mus), row('Volume', vol), row('Reduce motion (no shake/flash)', rm), row('Text size', ts),
        el('h3', { text: 'Your save' }),
        el('p', { class: 'muted', text: this.persisted ? 'Progress saves automatically in this browser. Export a file to back it up or move it to another computer. Save files keep working across game updates.' : 'This browser blocks storage. Export your save to keep progress.' }),
        el('div', { class: 'btn-row wrap' }, [
          btn('Export save file', function () { self.exportSave(); }, 'secondary'),
          btn('Import save file', function () { self.importSave(); }, 'secondary'),
          btn('Start over…', function () { self.resetSave(); }, 'ghost danger')
        ]),
        el('p', { class: 'muted small', text: 'Save format v' + this.save.version + ' · game v' + SE.version })
      ]);
      SE.ui.modal({ title: 'Settings', body: body });
    },

    exportSave: function () {
      this.persist();
      var blob = new Blob([SE.save.exportText(this.save)], { type: 'application/json' });
      var a = el('a', { href: URL.createObjectURL(blob), download: 'salvage-engineer-save-' + new Date().toISOString().slice(0, 10) + '.json' });
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      SE.ui.toast('Save exported.', 'good');
    },

    importSave: function () {
      var self = this;
      var inp = el('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
      inp.addEventListener('change', function () {
        var f = inp.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          try {
            var s = SE.save.importText(String(rd.result));
            self.save = s; self.persist(); self.applySettings();
            SE.ui.toast('Save loaded.', 'good');
            document.querySelectorAll('.modal-back').forEach(function (m) { m.remove(); });
            self.show('map');
          } catch (e) { SE.ui.toast('Could not import: ' + e.message, 'bad', 6000); }
        };
        rd.readAsText(f);
      });
      document.body.appendChild(inp); inp.click(); setTimeout(function () { inp.remove(); }, 60000);
    },

    resetSave: function () {
      var self = this;
      var body = el('div', {}, [
        el('p', { text: 'This erases all progress in this browser. Export a backup first if you might want it back.' }),
        el('div', { class: 'btn-row' }, [
          btn('Export backup', function () { self.exportSave(); }, 'secondary'),
          btn('Erase and start over', function () { self.save = SE.save.fresh(); self.persist(); document.querySelectorAll('.modal-back').forEach(function (m) { m.remove(); }); self.show('title'); }, 'danger')
        ])
      ]);
      SE.ui.modal({ title: 'Start over?', body: body });
    }
  };

  SE.game = game;
})(globalThis.SE);

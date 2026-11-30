/*
 * Yard steps: handheld levels played in the build yard.
 *
 * A level with a `yard` block opens the yard on the left instead of the old
 * scene stage, with the inspector at the top of the clipboard. Its steps can
 * use every ordinary step type (say, reveal, deeper, summary) plus:
 *
 *   build   set up or change something; waits until `until(ctx)` is true
 *           { type: 'build', who, text, yard, until, goalText, after, hint }
 *           `until` is checked after every edit, run and result. Return
 *           true when done, or a string to show as a nudge.
 *   watch   same as build, for "run it and look" moments; `until` usually
 *           checks ctx.result (the last finished run).
 *   rule    the law, written with the numbers the player just produced:
 *           { type: 'rule', title, eq: fn(ctx) | tex, text: fn(ctx) | md, formula }
 *   job     the scored goal: { type: 'job', id, who, text, yard, goal, timeout,
 *           goalText, hints: [...], margin(s) -> points off, grade: { part, key, spec },
 *           success: fn(ctx) | md }
 *           The run is judged by `goal` (judge.js). The score is the job score
 *           (hints, failed runs, margins); with `grade` the typed dial is also
 *           checked for units and figures by SE.checker.
 *   free    free play with the kit: { type: 'free', text, yard }
 *
 * Short screens: each card shows one short line or paragraph. Give a step
 * `brief` (one or two sentences) and `objective` (the one thing to do, under
 * about ten words, pinned on the yard). The full `text` moves behind the
 * Guide button. Without a brief, the card shows the text's first paragraph
 * (cut to two sentences) and links the rest to the guide. A level can set
 * `objective` for the banner shown during talk steps, and `pitch` for the
 * one line on its start card.
 *
 * `yard` on a step changes the yard: { design, bin, ghosts, goal, readouts,
 * camera, site, keep: true (keep the player's build), add: [parts] }. Missing
 * fields fall back to the level's own `yard` block.
 *
 * ctx (what until / eq / text functions get):
 *   ctx.yard, ctx.design, ctx.built, ctx.result (last finished run or null),
 *   ctx.runs, ctx.inst(id), ctx.find(type) -> first instance of a type,
 *   ctx.all(type), ctx.si(id, key) -> dial value in SI (NaN if unreadable),
 *   ctx.text(id, key), ctx.read(readoutId) -> live gauge value,
 *   ctx.fmt(si, unit, sf), ctx.values (scratch shared by the level), ctx.event
 */
(function (SE) {
  'use strict';
  var Y = SE.yard;
  if (!SE.Runner) return;          // Node: no UI
  var R = SE.Runner.prototype;
  var el, md, inline, btn;
  function bind() { el = SE.ui.el; md = SE.ui.md; inline = SE.ui.inline; btn = SE.ui.button; }

  var baseMount = R.mount, baseRender = R.renderStep, baseUnmount = R.unmount, baseComplete = R.complete, baseProgress = R.updateProgress;

  R.mount = function (root) {
    if (!this.level.yard) return baseMount.call(this, root);
    bind();
    var self = this;
    this.root = root;
    SE.ui.clear(root);
    this.yardEl = el('div', { class: 'stage-wrap yard-wrap' });
    this.log = el('div', { class: 'panel-log' });
    this.card = el('div', { class: 'panel-card' });
    this.inspector = el('div', { class: 'yard-inspector' });
    this.panel = el('aside', { class: 'panel clipboard', 'aria-live': 'polite' }, [
      el('div', { class: 'clip' }),
      el('div', { class: 'panel-head' }, [
        el('div', { class: 'panel-kicker', text: 'Handheld · ' + this.level.id + ((this.level.sections || []).length ? ' · Sections ' + this.level.sections.join(', ') : '') }),
        el('div', { class: 'panel-head-row' }, [el('h1', { class: 'panel-title', text: this.level.title }),
          btn('📖 Guide', function () { self.openGuide(); }, 'ghost small guide-btn', { title: 'The full explanation, what this level teaches, and the controls' })]),
        this.progress = el('div', { class: 'step-progress' })
      ]),
      this.card, this.inspector, this.log
    ]);
    root.appendChild(el('div', { class: 'play-layout yard-layout' }, [this.yardEl, this.panel]));
    this.ctx = this.makeCtx();
    this.setYard({});
    this.begin();
  };

  R.unmount = function () {
    if (this.yard) this.yard.unmount();
    if (this.level.yard) { this.dead = true; return; }
    return baseUnmount.call(this);
  };

  // (Re)configure the yard for a step.
  R.setYard = function (cfg) {
    var base = this.level.yard || {};
    cfg = cfg || {};
    var keep = cfg.keep && this.yard;
    var design = keep ? this.yard.design : (cfg.design || base.design || { parts: [] });
    if (cfg.add) { design = Y.cloneDesign(design); cfg.add.forEach(function (p) { design.parts.push(Y.makeInstance(p.type, p)); }); }
    var opts = Object.assign({}, base, cfg, { design: design });
    delete opts.keep; delete opts.add;
    if (!('goal' in cfg)) opts.goal = null;
    if (this.yard) { opts.units = this.yard.units; opts.overlays = Object.assign({}, this.yard.overlays, cfg.overlays || {}); this.yard.unmount(); }
    var y = new Y.Yard(opts);
    if (keep) { y.used = this.yard.used; }
    this.yard = y;
    y.mount(this.yardEl, this.inspector);
    var self = this;
    ['change', 'run', 'result', 'reset', 'break', 'poke'].forEach(function (t) { y.on(t, function (e) { self.yardEvent(t, e); }); });
    y.on('run', function () { if (SE.rewards) SE.juice.badges(SE.rewards.countRun(self.save)); });
    return y;
  };
  R.yardEvent = function (type, e) {
    this.ctx.event = { type: type, data: e };
    (this.yardWatchers || []).slice().forEach(function (fn) { fn(type, e); });
  };
  R.watchYard = function (fn) { (this.yardWatchers = this.yardWatchers || []).push(fn); };
  R.clearYardWatchers = function () { this.yardWatchers = []; };

  R.yardCtx = function () {
    var y = this.yard, ctx = this.ctx;
    ctx.yard = y; ctx.design = y.design; ctx.built = y.built; ctx.result = y.lastResult; ctx.runs = y.runs;
    ctx.inst = function (id) { return y.inst(id); };
    ctx.find = function (type) { return y.design.parts.filter(function (p) { return p.type === type; })[0] || null; };
    ctx.all = function (type) { return y.design.parts.filter(function (p) { return p.type === type; }); };
    ctx.text = function (id, key) { var i = y.gradePart(id); return i ? i.dials[key] : null; };
    ctx.si = function (id, key) {
      var i = typeof id === 'string' ? y.inst(id) : id; if (!i) return NaN;
      var dl = Y.partDef(i.type).dials.filter(function (d) { return d.key === key; })[0];
      if (!dl) return NaN;
      if (dl.choice) return i.dials[key];
      var r = Y.dial.parse(i.dials[key], dl.q); return r.ok ? r.si : NaN;
    };
    ctx.read = function (rid) { var r = y.built.readouts.filter(function (x) { return x.id === rid; })[0]; return r ? r.read(y.built.world) : NaN; };
    ctx.fmt = function (si, unit, sf) { return Y.dial.format(si, unit, sf || 3); };
    return ctx;
  };

  function val(x, ctx) { return typeof x === 'function' ? x(ctx) : x; }

  // The short version of a card's text: the first paragraph, cut to two sentences.
  function shorten(text) {
    text = String(text || '').trim();
    if (!text) return { short: '', more: false };
    var paras = text.split(/\n\s*\n/), first = paras[0], cut = false;
    if (/^\s*[-*]\s/.test(first) || /^\s*\$\$/.test(first)) return { short: first, more: paras.length > 1 };
    if (first.length > 260) {
      var m = first.match(/^([\s\S]{20,}?[.!?](?:\*\*)?["”]?)\s+([\s\S]{10,}?[.!?](?:\*\*)?["”]?)(\s|$)/);
      if (m && m[1].length + m[2].length < first.length - 20) { first = m[1] + ' ' + m[2]; cut = true; }
    }
    return { short: first, more: cut || paras.length > 1 };
  }
  Y.shorten = shorten;

  // Body of a card: the brief (or the shortened text) and a link to the full text in the guide.
  R.briefBody = function (s, ctx, textKey) {
    var self = this, full = val(s[textKey || 'text'], ctx) || '';
    var b = s.brief != null ? { short: val(s.brief, ctx), more: !!full } : shorten(full);
    this.guideNow = { title: s.title || null, text: full, kicker: s.kicker };
    var box = el('div', { class: 'step-body step-brief', html: md(b.short || '') });
    if (b.more) box.appendChild(el('div', {}, [el('button', { class: 'guide-link', text: 'More in the guide ›', onclick: function () { self.openGuide(); } })]));
    return box;
  };

  R.openGuide = function () {
    var lv = this.level, now = this.guideNow, body = el('div', { class: 'guide-body' });
    if (now && now.text) body.appendChild(el('div', {}, [el('h3', { text: 'Right now' }), el('div', { class: 'guide-step step-body', html: md(now.text) })]));
    if (lv.goals) body.appendChild(el('div', {}, [el('h3', { text: 'What this level teaches' }), el('ul', {}, lv.goals.map(function (g) { return el('li', { html: inline(g) }); }))]));
    if (lv.intro) body.appendChild(el('div', {}, [el('h3', { text: 'The story' }), el('div', { class: 'step-body', html: md(lv.intro) })]));
    var y = this.yard;
    body.appendChild(el('div', {}, [el('h3', { text: 'Controls' }), el('div', { class: 'step-body', html: md('- **Parts bin** (left of the yard): click a part, then click in the yard to place it. Cables and other connectors take a click on each end.\n- **Properties** (right): click any part in the yard to see and change its dials, like mass or force. Type the unit: 240 kg, 2.5 kN, 40 cm.\n- **▶ Run** (top): the physics decides. Any build that meets the 🎯 objective counts. **↺ Reset** to change the build again.\n- **Live readouts** (under the yard): meters the simulation measures. They are read-only; click one to select its part.\n- Drag to move, **R** rotates, **Delete** removes. Scroll to zoom, right-drag to pan.') }),
      y ? btn('Show the controls tour', function () { m.close(); y.showCoach(); }, 'ghost small') : null]));
    var m = SE.ui.modal({ title: 'Guide · ' + lv.id + ' ' + lv.title, body: body, class: 'guide-modal' });
  };

  // What the pinned objective says for a step.
  R.objectiveFor = function (s) {
    var lv = this.level, ctx = this.yardCtx();
    var o = val(s.objective, ctx);
    if (s.type === 'job') return { text: o || s.goalText || 'Make it work, then press ▶ Run.', kind: 'job' };
    if (s.type === 'build' || s.type === 'watch') return { text: o || s.goalText || (s.type === 'watch' ? 'Press ▶ Run and watch.' : 'Set it up as shown.'), kind: s.type };
    if (s.type === 'free') return { text: o || 'Free play: try anything with the kit.', kind: 'free' };
    return lv.objective ? { text: val(lv.objective, ctx), kind: 'level' } : null;
  };

  // Which steps fold away. Talk cards ('say') merge into the card that
  // follows them; the optional extras after the last scored job (go deeper,
  // free play) and the summary move to the level-complete screen.
  R.planFlow = function () {
    var steps = this.level.steps, last = -1;
    steps.forEach(function (s, i) { if (s.type === 'job' && s.required !== false) last = i; });
    this.lastJobIdx = last;
    this.extras = []; this.summary = null; this.carry = []; this.carryGuide = [];
  };
  R.isDeferred = function (s) {
    if (this.playingExtra) return false;
    var i = this.level.steps.indexOf(s);
    if (i < 0) return false;
    if (s.type === 'summary') return true;
    return i > this.lastJobIdx && (s.type === 'deeper' || s.type === 'free');
  };
  R.isMergedTalk = function (s) {
    if (s.type !== 'say' || this.playingExtra) return false;
    var steps = this.level.steps, i = steps.indexOf(s);
    return i >= 0 && i < steps.length - 1;
  };
  // Talk and results from finished steps, shown at the top of the next card.
  R.addCarry = function (node, guideText) {
    this.carry.push(node);
    if (guideText) this.carryGuide.push(guideText);
  };
  R.flushCarry = function (into) {
    if (!this.carry.length) return;
    var box = el('div', { class: 'carry' }, this.carry);
    into = into || this.card.firstChild;
    if (into) into.insertBefore(box, into.firstChild); else this.card.appendChild(box);
    if (this.guideNow && this.carryGuide.length) this.guideNow.text = this.carryGuide.join('\n\n') + '\n\n' + (this.guideNow.text || '');
    this.carry = []; this.carryGuide = [];
  };

  R.renderStep = function (s, done) {
    if (!this.level.yard) return baseRender.call(this, s, done);
    if (!this.extras) this.planFlow();
    if (this.isDeferred(s)) {
      if (s.type === 'summary') this.summary = s; else this.extras.push(s);
      return done();
    }
    this.clearYardWatchers();
    if (s.yard) this.setYard(s.yard);
    else if (this.yard && this.yard.goal && s.type !== 'job') { this.yard.goal = null; }
    if (this.isMergedTalk(s)) {
      var ctx0 = this.yardCtx();
      var b = s.brief != null ? val(s.brief, ctx0) : shorten(val(s.text, ctx0)).short;
      this.addCarry(el('div', { class: 'carry-say' }, [whoHeader(s.who), el('div', { class: 'step-body step-brief', html: md(b || '') })]), val(s.text, ctx0) || b);
      if (s.onEnter) { try { s.onEnter(ctx0); } catch (e) { console.error(e); } }
      if (s.action) { Promise.resolve(s.action(this.ctx)).catch(function (e) { console.error(e); }); }
      return done();
    }
    if (this.yard) {
      this.yard.setObjective(this.objectiveFor(s));
      if (['say', 'rule', 'reveal', 'deeper', 'summary'].indexOf(s.type) >= 0 && this.yard.selected) this.yard.select(null);
    }
    var fn = { build: this.yardBuildStep, watch: this.yardBuildStep, rule: this.yardRuleStep, job: this.yardJobStep, free: this.yardFreeStep, say: this.yardSayStep, reveal: this.yardRevealStep }[s.type];
    if (!fn) { this.guideNow = { text: val(s.text, this.yardCtx()) || '' }; baseRender.call(this, s, done); this.flushCarry(); return; }
    if (s.onEnter) { try { s.onEnter(this.yardCtx()); } catch (e) { console.error(e); } }
    fn.call(this, s, done);
    this.flushCarry();
    var c = this.card;
    c.classList.remove('card-in'); void c.offsetWidth; c.classList.add('card-in');
    setTimeout(function () { c.scrollIntoView && c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30);
  };

  // A thin progress bar with a star for each scored job.
  R.updateProgress = function (i) {
    if (!this.level.yard) return baseProgress.call(this, i);
    var steps = this.level.steps, n = steps.length, p = SE.ui.clear(this.progress);
    p.classList.add('trail-bar');
    p.appendChild(el('span', { class: 'trail-fill', style: { width: Math.max(0, Math.min(100, (i / n) * 100)) + '%' } }));
    var self = this;
    steps.forEach(function (s, k) {
      if (s.type !== 'job' || s.required === false) return;
      var got = SE.rewards ? SE.rewards.bestStars(self.save, s.id) : 0;
      p.appendChild(el('span', { class: 'trail-star' + (got ? ' on' : '') + (k < i ? ' past' : ''), style: { left: ((k + 0.5) / n * 100) + '%' }, title: got ? got + ' ★' : 'Scored job', text: '★' }));
    });
  };

  function whoHeader(who) {
    var W = { hask: ['Hask', 'old bridge inspector', 'who-hask'], juno: ['Juno', 'settlement chief', 'who-juno'], radio: ['Radio', '', 'who-radio'] };
    var w = W[who || 'hask']; if (!w) return el('span');
    return el('div', { class: 'who ' + w[2] }, [el('span', { class: 'who-badge', text: w[0][0] }), el('span', { class: 'who-name', text: w[0] }), w[1] ? el('span', { class: 'who-role', text: w[1] }) : null]);
  }

  /* -------------------------------------------------------- build/watch */
  R.yardBuildStep = function (s, done) {
    var self = this;
    var c = el('div', { class: 'step step-' + s.type });
    c.appendChild(whoHeader(s.who));
    c.appendChild(el('div', { class: 'step-kicker', text: s.kicker || (s.type === 'watch' ? 'Run it and watch' : 'Set it up') }));
    c.appendChild(this.briefBody(s, this.yardCtx()));
    var status = el('div', { class: 'goal-status' });
    var nudge = el('div', { class: 'sim-msg' });
    var cont = btn(s.next || 'Continue ▸', function () { if (cont.dataset.used) return; cont.dataset.used = '1'; self.clearYardWatchers(); done(); }, 'primary', { disabled: s.until ? 'disabled' : null });
    if (s.until && s.auto !== false) cont.classList.add('auto-next');
    c.appendChild(status); c.appendChild(nudge);
    var row = el('div', { class: 'btn-row' }, [cont]);
    if (s.hint) row.insertBefore(btn('Hint', function () { nudge.innerHTML = md(val(s.hint, self.yardCtx())); }, 'ghost'), cont);
    c.appendChild(row);
    this.card.appendChild(c);
    if (!s.until) return;
    var met = false;
    var check = function (type) {
      if (met || self.dead) return;
      var r;
      try { r = s.until(self.yardCtx(), type); } catch (e) { console.error(e); r = false; }
      if (r === true) {
        met = true; cont.disabled = false;
        if (self.yard) self.yard.setObjectiveStatus('pass');
        status.innerHTML = '✔ ' + inline(s.goalText || 'Done'); status.classList.add('met');
        nudge.innerHTML = '';
        SE.audio && SE.audio.play('success', { volume: 0.5 });
        var afterTxt = s.after ? val(s.after, self.yardCtx()) : '';
        if (afterTxt) c.insertBefore(el('div', { class: 'feedback good', html: md(afterTxt) }), row);
        // Done: move on by itself. What happened rides along on the next card.
        if (s.auto !== false) {
          cont.classList.add('jc-pulse');
          setTimeout(function () {
            if (self.dead || !c.parentNode) return;
            self.addCarry(el('div', { class: 'carry-done' }, [el('div', { class: 'goal-status met', html: '✔ ' + inline(s.goalText || 'Done') }), afterTxt ? el('div', { class: 'step-body', html: md(afterTxt) }) : null]), afterTxt);
            cont.click();
          }, afterTxt ? 900 : 650);
        }
      } else if (typeof r === 'string') nudge.innerHTML = md(r);
    };
    this.watchYard(check);
    check('enter');
  };

  /* --------------------------------------------------------------- rule */
  R.yardRuleStep = function (s, done) {
    var ctx = this.yardCtx();
    var c = el('div', { class: 'step step-rule law-card' });
    c.appendChild(el('div', { class: 'step-kicker', text: s.kicker || 'What you just saw' }));
    if (s.title) c.appendChild(el('h2', { class: 'law-title', text: s.title }));
    if (s.law) c.appendChild(el('div', { class: 'eq-block big', html: SE.eq.html(s.law) }));
    var eq = val(s.eq, ctx);
    if (eq) [].concat(eq).forEach(function (e) { c.appendChild(el('div', { class: 'eq-block', html: SE.eq.html(e) })); });
    c.appendChild(this.briefBody(s, ctx));
    if (s.formula) c.appendChild(el('div', { class: 'muted small', text: '→ added to your formula sheet' }));
    c.appendChild(el('div', { class: 'btn-row' }, [btn('Got it ▸', done, 'primary')]));
    this.card.appendChild(c);
    SE.audio && SE.audio.play('stamp', { volume: 0.4 });
  };

  /* -------------------------------------------------------- say, reveal */
  R.yardSayStep = function (s, done) {
    var c = el('div', { class: 'step step-say' });
    c.appendChild(whoHeader(s.who));
    c.appendChild(this.briefBody(s, this.yardCtx()));
    var go = btn(s.next || 'Continue ▸', function () { done(); }, 'primary');
    c.appendChild(el('div', { class: 'btn-row' }, [go]));
    this.card.appendChild(c);
    if (s.action) { var self = this; Promise.resolve(s.action(this.ctx)).catch(function (e) { console.error(e); }); }
    setTimeout(function () { go.focus(); }, 40);
  };
  R.yardRevealStep = function (s, done) {
    var c = el('div', { class: 'step step-reveal law-card' });
    c.appendChild(el('div', { class: 'step-kicker', text: s.kicker || 'Principle' }));
    if (s.title) c.appendChild(el('h2', { class: 'law-title', text: s.title }));
    if (s.eq) c.appendChild(el('div', { class: 'eq-block big', html: SE.eq.html(s.eq, s.tag) }));
    c.appendChild(this.briefBody(s, this.yardCtx()));
    if (s.table) c.appendChild(SE.tools.table(s.table));
    if (s.formula) c.appendChild(el('div', { class: 'muted small', text: '→ added to your formula sheet' }));
    c.appendChild(el('div', { class: 'btn-row' }, [btn('Got it ▸', done, 'primary')]));
    this.card.appendChild(c);
    SE.audio && SE.audio.play('stamp', { volume: 0.4 });
  };

  /* -------------------------------------------------------------- intro */
  var baseBegin = R.begin;
  R.begin = function () {
    if (!this.level.yard) return baseBegin.call(this);
    // No start card: the level opens straight on its first step. The story
    // and goals stay one click away in the Guide.
    this.guideNow = null;
    this.planFlow();
    this.run(0);
  };

  /* ---------------------------------------------------------------- job */
  R.yardJobStep = function (s, done) {
    var self = this, y = this.yard;
    y.goal = (s.yard && s.yard.goal) || s.goal;
    y.timeout = s.timeout || y.timeout;
    if (s.timeoutText) y.opts.timeoutText = s.timeoutText;
    y.failedRuns = 0;
    var c = el('div', { class: 'step step-job task-card' });
    c.appendChild(whoHeader(s.who));
    c.appendChild(el('div', { class: 'step-kicker', text: s.required === false ? 'Optional job' : 'The job' }));
    c.appendChild(this.briefBody(s, this.yardCtx()));
    var status = el('div', { class: 'goal-status' });
    var hintBox = el('div', { class: 'hints' });
    var fb = el('div', { class: 'feedback-slot' });
    var hintTier = 0, solved = false;
    var row = el('div', { class: 'btn-row' });
    var hintBtn = null;
    if (s.hints && s.hints.length) {
      hintBtn = btn('💡 Hint', function () {
        if (hintTier >= s.hints.length) return;
        hintTier++; self.save.stats.hintsUsed++;
        hintBox.appendChild(el('div', { class: 'hint tier-' + hintTier, html: md(val(s.hints[hintTier - 1], self.yardCtx())) }));
        if (hintTier < s.hints.length) hintBtn.innerHTML = inline('💡 Another hint');
        else hintBtn.disabled = true;
      }, 'ghost');
      row.appendChild(hintBtn);
    }
    var cont = btn('Continue ▸', function () { self.clearYardWatchers(); done(); }, 'primary', { disabled: 'disabled' });
    if (s.required === false) cont.disabled = false;
    row.appendChild(cont);
    [status, hintBox, fb, row].forEach(function (n) { c.appendChild(n); });
    this.card.appendChild(c);

    var view = this.yardEl.querySelector('.yard-view');
    this.watchYard(function (type, e) {
      if (type === 'run') { SE.ui.clear(fb); }
      if (type !== 'result') return;
      var ctx = self.yardCtx();
      if (!e.pass) {
        SE.ui.clear(fb);
        SE.juice.fail(view, SE.juice.missLine(y.failedRuns));
        fb.appendChild(el('div', { class: 'feedback bad' }, [el('div', { class: 'feedback-head', text: 'Not yet.' }), el('div', { html: md(e.reason || '') }),
          (function () { var t = s.onFail && val(s.onFail, ctx); return t ? el('div', { class: 'sim-msg', html: md(t) }) : null; })()]));
        return;
      }
      var score = Y.jobScore(s, { pass: true, state: e.state, hintTier: hintTier, failedRuns: y.failedRuns });
      var graded = null;
      if (s.grade) {
        var txt = ctx.text(s.grade.part, s.grade.key);
        graded = SE.checker.check(txt, s.grade.spec);
        var gscore = SE.scoring.taskScore({ result: graded, spec: s.grade.spec, hintTier: hintTier, wrongAttempts: y.failedRuns });
        score = Math.round((score + gscore) / 2);
      }
      var firstRun = y.failedRuns === 0;
      var award = s.id && !s.deeper ? SE.rewards.award(self.save, { id: s.id, score: score, chapter: self.level.chapter, firstRun: firstRun, hints: hintTier }) : { stars: SE.rewards.stars(score), gained: 0, badges: [] };
      if (s.id) self.recordTask(s.id, score);
      if (!solved) self.save.stats.tasksSolved++;
      solved = true;
      status.innerHTML = '✔ ' + inline(s.goalText || 'Job done'); status.classList.add('met');
      var flair = [];
      if (firstRun) flair.push('🎯 First try!');
      if (!hintTier) flair.push('✋ No hints');
      SE.juice.jobDone(view, award, { flair: flair });
      SE.ui.clear(fb);
      fb.appendChild(el('div', { class: 'feedback good' }, [
        el('div', { class: 'feedback-head' }, [el('span', { text: 'Job done ' }), SE.juice.starRow(award.stars, 3)]),
        s.success ? el('div', { class: 'step-body', html: md(val(s.success, ctx) || '') }) : null,
        graded && graded.feedback ? el('div', { class: 'muted small', text: graded.feedback }) : null,
        award.stars < 3 ? el('div', { class: 'muted small', text: 'Want ★★★? Fewer misses and no hints. Run it again any time.' }) : null
      ]));
      cont.disabled = false;
      cont.classList.add('jc-pulse');
      self.updateProgress(self.level.steps.indexOf(s) + 1);
      self.game.persist();
    });
  };

  /* --------------------------------------------------------------- free */
  R.yardFreeStep = function (s, done) {
    var self = this;
    var c = el('div', { class: 'step step-free' });
    c.appendChild(whoHeader(s.who));
    c.appendChild(el('div', { class: 'step-kicker', text: 'Free play' }));
    c.appendChild(s.text ? this.briefBody(s, this.yardCtx()) : el('div', { class: 'step-body', text: 'The yard is yours. Try anything.' }));
    if (s.prompts) c.appendChild(el('details', { class: 'prompts-box' }, [el('summary', { text: 'Ideas to try (' + s.prompts.length + ')' }), el('ul', { class: 'prompts' }, s.prompts.map(function (p) { return el('li', { html: inline(p) }); }))]));
    c.appendChild(el('div', { class: 'btn-row' }, [btn(s.next || 'Done playing ▸', function () { self.clearYardWatchers(); done(); }, 'primary')]));
    this.card.appendChild(c);
  };

  // Level complete: stars, what you now know, the optional extras, and one
  // big button to the next stop on the trail.
  R.complete = function () {
    if (!this.level.yard) return baseComplete.call(this);
    var self = this, lv = this.level, R0 = SE.rewards;
    this.archiveCard();
    if (!this.completed) {
      this.completed = true;
      this.applySideEffects({ unlock: lv.unlocks && lv.unlocks.tools, formula: lv.unlocks && lv.unlocks.formulas, material: lv.unlocks && lv.unlocks.materials });
      var ids0 = R0.trail(lv.chapter).filter(function (t) { return t.id === lv.id; })[0];
      var wasDone = !!this.lvState.done;
      this.lvState.done = true;
      this.lvState.mastery = Math.max(this.lvState.mastery || 0, SE.scoring.mastery(ids0 ? ids0.tasks : [], this.save.bests));
      this.save.stats.playSeconds += Math.round((Date.now() - this.started) / 1000);
      if (!wasDone && ids0) SE.juice.badges(R0.stopFinished(this.save, lv.chapter, ids0));
      this.game.persist();
      this.game.refreshTopbar();
    }
    if (this.yard) { this.yard.setObjective({ text: 'Level complete!', kind: 'level' }); this.yard.setObjectiveStatus('pass'); }
    var stop = R0.trail(lv.chapter).filter(function (t) { return t.id === lv.id; })[0] || { tasks: [] };
    var got = R0.starsFor(this.save, stop.tasks);
    var next = this.game.stopAfter(lv.chapter, lv.id);
    var extras = (this.extras || []).map(function (x) {
      var label = x.type === 'deeper' ? '🔍 Go deeper: ' + x.title : '🧪 Free play in this yard';
      return btn(label, function () { self.playExtra(x); }, 'ghost');
    });
    var c = el('div', { class: 'step level-complete' }, [
      el('div', { class: 'step-kicker', text: 'Level complete' }),
      el('h2', { class: 'law-title', text: lv.title }),
      el('div', { class: 'lc-stars' }, [SE.juice.starRow(got.got, got.max, 'big')]),
      el('div', { class: 'muted small', text: got.got + ' of ' + got.max + ' stars' + (got.got < got.max ? '. Replay a job any time to earn the rest.' : '. Perfect!') }),
      this.summary ? el('details', { class: 'lc-know', open: 'open' }, [el('summary', { text: 'What you now know' }),
        el('ul', { class: 'summary-points' }, (this.summary.points || []).map(function (p) { return el('li', { html: inline(p) }); }))]) : null,
      el('div', { class: 'btn-row' }, [
        next ? btn('Next: ' + next.ref.title + ' ▸', function () { self.game.openStop(lv.chapter, next); }, 'primary big') : btn('Back to the trail ▸', function () { self.game.show('act', { chapter: lv.chapter }); }, 'primary big'),
        next ? btn('Trail', function () { self.game.show('act', { chapter: lv.chapter }); }, 'ghost') : null
      ]),
      extras.length ? el('div', { class: 'lc-extras' }, [el('div', { class: 'muted small', text: 'Optional extras' })].concat(extras)) : null
    ]);
    this.card.appendChild(c);
    this.flushCarry(c);
    this.updateProgress(lv.steps.length);
    SE.audio && SE.audio.play('unlock');
    var view = this.yardEl && this.yardEl.querySelector('.yard-view');
    if (view) SE.juice.sparks(view, 40);
  };

  // Play one optional extra from the complete screen, then come back to it.
  R.playExtra = function (x) {
    var self = this;
    this.playingExtra = true;
    this.archiveCard();
    this.renderStep(x, function () { self.applySideEffects(x); self.playingExtra = false; self.complete(); });
  };
})(globalThis.SE);

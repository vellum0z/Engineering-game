/*
 * Manual projects in the build yard.
 *
 * A project with a `yard` block opens the yard with the full parts library
 * and a job card instead of the old work order of answer boxes:
 *
 *   SE.content.registerProject('ch01', {
 *     id: 'P1', title, order, brief, conditions: [...], deeper: [...], debrief,
 *     yard: { site, design, camera, bin: 'library' (default) | [...] },
 *     jobs: [{ id: 'P1.lift', label: 'markup', objective: 'short line pinned on the yard', goal, timeout, hints: [nudge, method, worked],
 *              margin(s) -> points off, grade: { part, key, spec }, design (fresh start),
 *              success: md, onFail: fn(ctx) -> md }],
 *     solutions: { 'P1.lift': { add: [...], set: {...} } }      // reference builds (tests)
 *   });
 *
 * The project can set `pitch` (one or two sentences for the start card); the
 * full brief and site conditions sit behind the Job card tab and the Guide.
 * Jobs are signed off one at a time. Pick a job, build, press Run: the
 * simulation judges it. Each job keeps the player's build when they move
 * on unless it gives its own `design`.
 */
(function (SE) {
  'use strict';
  var Y = SE.yard;
  if (!SE.Manual) return;
  var M = SE.Manual.prototype;
  var el, md, inline, btn;
  var baseMount = M.mount, baseUnmount = M.unmount, baseShow = M.show;

  M.mount = function (root) {
    if (!this.p.yard) return baseMount.call(this, root);
    el = SE.ui.el; md = SE.ui.md; inline = SE.ui.inline; btn = SE.ui.button;
    var self = this, p = this.p;
    SE.ui.clear(root);
    this.yardEl = el('div', { class: 'stage-wrap yard-wrap' });
    this.inspector = el('div', { class: 'yard-inspector' });
    this.body = el('div', { class: 'panel-body' });
    root.appendChild(el('div', { class: 'play-layout yard-layout' }, [this.yardEl, el('aside', { class: 'panel clipboard manual' }, [
      el('div', { class: 'clip' }),
      el('div', { class: 'panel-head' }, [el('div', { class: 'panel-kicker', text: 'Manual · ' + p.id }),
        el('div', { class: 'panel-head-row' }, [el('h1', { class: 'panel-title', text: p.title }), btn('📖 Guide', function () { self.openGuide(); }, 'ghost small guide-btn', { title: 'The full job card, site conditions and controls' })])]),
      this.body, this.inspector
    ])]));
    this.ctx = { save: this.save, project: p, values: {} };
    var first = p.jobs.findIndex(function (j) { return !self.jobState(j).solved; });
    this.jobIndex = first < 0 ? 0 : first;
    this.makeYard(Object.assign({ bin: 'library' }, p.yard));
    this.show('jobs');
  };

  M.makeYard = function (opts) {
    if (this.yard) { opts.units = this.yard.units; this.yard.unmount(); }
    var self = this;
    this.yard = new Y.Yard(Object.assign({ unlocked: this.save.unlocks }, opts));
    this.yard.mount(this.yardEl, this.inspector);
    this.yard.on('result', function (r) { self.onResult(r); });
    this.yard.on('run', function () { if (SE.rewards) SE.juice.badges(SE.rewards.countRun(self.save)); });
    return this.yard;
  };

  M.unmount = function () { if (this.yard) { this.yard.unmount(); return; } return baseUnmount.call(this); };

  M.show = function (id) {
    if (!this.p.yard) return baseShow.call(this, id);
    SE.ui.clear(this.body);
    return this.yardJobs();
  };

  function stripMd(t) { return String(t || '').replace(/\$[^$]*\$/g, '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim(); }
  function jobObjective(j) {
    if (j.objective) return j.objective;
    var t = stripMd(j.label), m = t.match(/^(.{8,140}?[.!?])(\s|$)/);
    return m ? m[1] : t.slice(0, 140);
  }

  M.openGuide = function () {
    var p = this.p, j = this.p.jobs[this.jobIndex], body = el('div', { class: 'guide-body' });
    if (j) body.appendChild(el('div', {}, [el('h3', { text: 'This job' }), el('div', { class: 'guide-step step-body', html: md(j.label) })]));
    if (p.conditions) body.appendChild(el('div', {}, [el('h3', { text: 'Site conditions' }), el('ul', {}, p.conditions.map(function (c) { return el('li', { html: inline(c) }); }))]));
    body.appendChild(el('div', {}, [el('h3', { text: 'Job card' }), el('div', { class: 'step-body', html: md(p.brief) })]));
    var y = this.yard;
    body.appendChild(el('div', {}, [el('h3', { text: 'Controls' }), el('div', { class: 'step-body', html: md('- **Parts bin** (left of the yard): click a part, then click in the yard to place it. Cables and other connectors take a click on each end.\n- **Properties** (right): click any part in the yard to see and change its dials, like mass or force. Type the unit: 240 kg, 2.5 kN, 40 cm.\n- **▶ Run** (top): the physics decides. Any build that meets the 🎯 objective counts. **↺ Reset** to change the build again.\n- **Live readouts** (under the yard): meters the simulation measures. They are read-only; click one to select its part.\n- Drag to move, **R** rotates, **Delete** removes. Scroll to zoom, right-drag to pan.') }),
      btn('Show the controls tour', function () { m.close(); y.showCoach(); }, 'ghost small')]));
    var m = SE.ui.modal({ title: 'Guide · ' + p.id + ' ' + p.title, body: body, class: 'guide-modal' });
  };

  M.jobState = function (j) {
    return this.st.deliverables[j.id] = this.st.deliverables[j.id] || { solved: false, hintTier: 0, wrong: 0 };
  };

  M.yardJobs = function () {
    var self = this, p = this.p;
    var pitch = p.pitch || (Y.shorten ? Y.shorten(p.brief).short : p.brief);
    var doneN = p.jobs.filter(function (j) { return self.jobState(j).solved; }).length;
    this.body.appendChild(el('div', { class: 'brief carry-say' }, [
      el('div', { class: 'who who-juno' }, [el('span', { class: 'who-badge', text: 'J' }), el('span', { class: 'who-name', text: 'Juno' }), el('span', { class: 'who-role', text: 'settlement chief' })]),
      el('div', { class: 'step-body step-brief', html: md(pitch) })
    ]));
    this.body.appendChild(el('div', { class: 'job-meter' }, [
      el('span', { class: 'muted small', text: doneN + ' / ' + p.jobs.length + ' jobs signed off' }),
      SE.juice.starRow(SE.rewards.starsFor(this.save, p.jobs.map(function (j) { return j.id; })).got, p.jobs.length * 3, 'small')
    ]));
    var list = el('div', { class: 'work-order' });
    p.jobs.forEach(function (j, i) {
      var js = self.jobState(j), active = i === self.jobIndex;
      var c = el('div', { class: 'deliverable' + (js.solved ? ' solved' : '') + (active ? ' active' : ''), onclick: active ? null : function () { self.selectJob(i); }, title: active ? null : (js.solved ? 'Redo this job' : 'Work on this job') });
      c.appendChild(el('div', { class: 'deliverable-head' }, [
        el('span', { class: 'deliverable-num', text: js.solved ? '✔' : String(i + 1) }),
        el('div', { class: 'deliverable-label', html: active ? md(j.label) : inline(jobObjective(j)) }),
        js.solved ? SE.juice.starRow(SE.rewards.bestStars(self.save, j.id), 3, 'small') : null
      ]));
      if (!active) { list.appendChild(c); return; }
      var hints = el('div', { class: 'hints' });
      for (var h = 0; h < js.hintTier; h++) hints.appendChild(hintEl(j, h));
      c.appendChild(hints);
      c.appendChild(self.jobFeedback = el('div', { class: 'task-feedback' }));
      var row = el('div', { class: 'btn-row' }, [btn('▶ Run the test', function () { self.yard.run(); }, 'primary')]);
      if (j.hints && js.hintTier < j.hints.length) {
        row.appendChild(btn(js.hintTier ? '💡 Another hint' : '💡 Hint', function () {
          js.hintTier++; self.save.stats.hintsUsed++; SE.game.persist(); self.show('jobs');
        }, 'ghost'));
      }
      c.appendChild(row);
      list.appendChild(c);
    });
    this.body.appendChild(list);
    if (doneN === p.jobs.length) this.body.appendChild(this.finishCard());
    this.armJob();
  };

  // All jobs signed off: the debrief, stars and the next stop.
  M.finishCard = function () {
    var self = this, p = this.p, ids = p.jobs.map(function (j) { return j.id; });
    if (!this.st.done) {
      this.st.done = true; this.st.mastery = SE.scoring.mastery(ids, this.save.bests);
      this.save.stats.playSeconds += Math.round((Date.now() - this.started) / 1000);
      var stop = SE.rewards.trail(p.chapter).filter(function (t) { return t.id === p.id; })[0];
      if (stop) SE.juice.badges(SE.rewards.stopFinished(this.save, p.chapter, stop));
      SE.game.persist(); SE.game.refreshTopbar();
      SE.audio && SE.audio.play('unlock');
    }
    var got = SE.rewards.starsFor(this.save, ids), next = SE.game.stopAfter(p.chapter, p.id);
    return el('div', { class: 'step level-complete' }, [
      el('div', { class: 'step-kicker', text: 'Project complete' }),
      el('div', { class: 'lc-stars' }, [SE.juice.starRow(got.got, got.max, 'big')]),
      p.debrief ? el('div', { class: 'step-body', html: md(p.debrief) }) : null,
      p.deeper ? el('details', { class: 'lc-know' }, [el('summary', { text: 'Beyond the book: what this brief made you handle' }), el('ul', {}, p.deeper.map(function (x) { return el('li', { html: inline(x) }); }))]) : null,
      el('div', { class: 'btn-row' }, [
        next ? btn('Next: ' + next.ref.title + ' ▸', function () { SE.game.openStop(p.chapter, next); }, 'primary big') : btn('Back to the trail ▸', function () { SE.game.show('act', { chapter: p.chapter }); }, 'primary big'),
        next ? btn('Trail', function () { SE.game.show('act', { chapter: p.chapter }); }, 'ghost') : null
      ])
    ]);
  };

  M.selectJob = function (i) {
    this.jobIndex = i;
    var j = this.p.jobs[i];
    if (j.design) this.makeYard(Object.assign({ bin: 'library' }, this.p.yard, j.yard || {}, { design: j.design }));
    this.show('jobs');
  };

  M.armJob = function () {
    var j = this.p.jobs[this.jobIndex];
    this.yard.setObjective({ text: jobObjective(j), kind: 'job' });
    if (this.jobState(j).solved) this.yard.setObjectiveStatus('pass');
    this.yard.goal = j.goal;
    this.yard.timeout = j.timeout || 30;
    this.yard.failedRuns = this.jobState(j).wrong;
  };

  M.onResult = function (r) {
    var j = this.p.jobs[this.jobIndex], js = this.jobState(j), fb = this.jobFeedback;
    if (!fb) return;
    var view = this.yardEl.querySelector('.yard-view');
    SE.ui.clear(fb);
    if (!r.pass) {
      js.wrong++;
      SE.juice.fail(view, SE.juice.missLine(js.wrong));
      var ctx = { result: r, yard: this.yard };
      fb.appendChild(el('div', { class: 'feedback bad' }, [el('div', { class: 'feedback-head', text: 'Not yet.' }), el('div', { html: md(r.reason) }),
        (function () { var t = j.onFail && j.onFail(ctx); return t ? el('div', { class: 'sim-msg', html: md(t) }) : null; })()]));
      SE.game.persist();
      return;
    }
    var score = Y.jobScore(j, { pass: true, state: r.state, hintTier: js.hintTier, failedRuns: js.wrong });
    if (j.grade) {
      var inst = this.yard.gradePart(j.grade.part);
      var res = SE.checker.check(inst ? inst.dials[j.grade.key] : '', j.grade.spec);
      score = Math.round((score + SE.scoring.taskScore({ result: res, spec: j.grade.spec, hintTier: js.hintTier, wrongAttempts: js.wrong })) / 2);
    }
    var first = !js.solved, firstRun = js.wrong === 0;
    var award = SE.rewards.award(this.save, { id: j.id, score: score, chapter: this.p.chapter, firstRun: firstRun, hints: js.hintTier });
    js.solved = true; js.score = Math.max(js.score || 0, score);
    SE.save.recordBest(this.save, j.id, score);
    if (first) this.save.stats.tasksSolved++;
    SE.game.persist();
    var flair = [];
    if (firstRun) flair.push('🎯 First try!');
    if (!js.hintTier) flair.push('✋ No hints');
    var self = this, next = this.p.jobs.findIndex(function (x) { return !self.jobState(x).solved; });
    SE.juice.jobDone(view, award, { title: 'SIGNED OFF', flair: flair });
    // Redraw the list so the tick and stars show, then put the result back on the job.
    this.show('jobs');
    fb = this.jobFeedback;
    fb.appendChild(el('div', { class: 'feedback good' }, [
      el('div', { class: 'feedback-head' }, [el('span', { text: '✔ Signed off ' }), SE.juice.starRow(award.stars, 3)]),
      j.success ? el('div', { class: 'sim-msg', html: md(typeof j.success === 'function' ? j.success({ result: r, yard: this.yard }) : j.success) }) : null
    ]));
    if (next >= 0 && next !== this.jobIndex) fb.appendChild(el('div', { class: 'btn-row' }, [btn('Next job ▸', function () { self.selectJob(next); }, 'primary jc-pulse')]));
  };

  function hintEl(j, h) {
    var names = ['Nudge', 'Method', 'Worked step'];
    return el('div', { class: 'hint tier' + (h + 1) }, [el('span', { class: 'hint-tier', text: names[h] }), el('div', { html: md(j.hints[h]) })]);
  }

})(globalThis.SE);

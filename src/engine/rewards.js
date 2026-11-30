/*
 * Rewards: stars, scrap, settlement rank and badges.
 *
 * Everything here is worked out from the save's best scores, so old saves
 * pick up their stars straight away and nothing needs a save migration.
 * The only stored extras are save.unlocks.badges (badge ids) and two
 * counters in save.stats (runs, cleanStreak), all optional.
 *
 *   stars(score)        0 (not done) or 1 to 3 for a job's best score
 *   chapterStars(save, chId) -> { got, max }
 *   rank(stars)         the settlement rank for a star total
 *   trail(chId)         the stops of a chapter in play order
 *   award(save, info)   called when a job passes; returns what changed
 *
 * Nothing is ever locked by stars: they are for fun and feedback.
 */
(function (SE) {
  'use strict';

  var SCRAP_PER_STAR = 10;

  function stars(score) {
    if (score == null || score <= 0) return 0;
    if (score >= 95) return 3;
    if (score >= 75) return 2;
    return 1;
  }

  function bestStars(save, id) { var b = save.bests[id]; return b ? stars(b.score) : 0; }

  function starsFor(save, ids) {
    var got = 0;
    ids.forEach(function (id) { got += bestStars(save, id); });
    return { got: got, max: ids.length * 3 };
  }

  function chapterStars(save, chId) { return starsFor(save, SE.content.scoredTasks(chId)); }

  function totalStars(save) {
    var got = 0, max = 0;
    SE.content.allChapters().forEach(function (ch) { var s = chapterStars(save, ch.id); got += s.got; max += s.max; });
    return { got: got, max: max };
  }

  // Settlement ranks: the share of all stars reached so far.
  var RANKS = [
    { at: 0, name: 'Drifter', icon: '🥾' },
    { at: 0.04, name: 'Scavenger', icon: '🔩' },
    { at: 0.2, name: 'Rigger', icon: '🪝' },
    { at: 0.4, name: 'Foreman', icon: '🦺' },
    { at: 0.65, name: 'Yard Boss', icon: '🏗' },
    { at: 0.9, name: 'Chief Engineer', icon: '⭐' }
  ];
  function rank(got, max) {
    var f = max ? got / max : 0, r = RANKS[0], i = 0;
    RANKS.forEach(function (x, k) { if (f >= x.at - 1e-9) { r = x; i = k; } });
    var next = RANKS[i + 1] || null;
    return { name: r.name, icon: r.icon, index: i, next: next ? { name: next.name, need: Math.max(0, Math.ceil(next.at * max - got)) } : null };
  }

  // A stop's scored ids: a level's required jobs, or a project's jobs.
  function stopTasks(stop) {
    if (stop.kind === 'project') return (stop.ref.deliverables || []).map(function (d) { return d.id; });
    var ids = [];
    SE.content.walkSteps(stop.ref.steps, function (s) {
      if ((s.type === 'task' || s.type === 'classify' || s.type === 'job') && s.id && s.required !== false && !s.deeper) ids.push(s.id);
    });
    return ids;
  }

  // Play order: every handheld level, then the manual projects as the
  // chapter's boss jobs (they draw on everything in the chapter).
  function trail(chId) {
    var ch = SE.content.chapter(chId);
    if (!ch) return [];
    var out = [];
    ch.levels.forEach(function (lv) { out.push({ kind: 'level', id: lv.id, ref: lv }); });
    ch.projects.forEach(function (p) { out.push({ kind: 'project', id: p.id, ref: p }); });
    out.forEach(function (s) { s.tasks = stopTasks(s); });
    return out;
  }

  function stopDone(save, chId, stop) {
    var st = save.chapters[chId];
    var m = st && (stop.kind === 'project' ? st.projects : st.levels)[stop.id];
    return !!(m && m.done);
  }

  // The first stop not finished yet (or null when the chapter is done).
  function nextStop(save, chId) {
    var t = trail(chId);
    for (var i = 0; i < t.length; i++) if (!stopDone(save, chId, t[i])) return t[i];
    return null;
  }

  /* -------------------------------------------------------------- badges */
  var BADGES = [
    { id: 'first-job', icon: '🔧', name: 'First Shift', text: 'Sign off your first job.' },
    { id: 'first-try', icon: '🎯', name: 'Clean Lift', text: 'Pass a job on the very first run.' },
    { id: 'hat-trick', icon: '🎩', name: 'Hat Trick', text: 'Pass three jobs in a row on the first run.' },
    { id: 'three-star', icon: '🌟', name: 'Gold Standard', text: 'Earn three stars on a job.' },
    { id: 'own-hands', icon: '✋', name: 'Own Hands', text: 'Pass a job without opening a hint.' },
    { id: 'tinkerer', icon: '🧪', name: 'Tinkerer', text: 'Run the yard 25 times.' },
    { id: 'manual', icon: '📋', name: 'Off the Leash', text: 'Finish a Manual project.' },
    { id: 'moon', icon: '🌙', name: 'Moon Rigger', text: 'Finish the Ghost Satellite project.' },
    { id: 'halfway', icon: '🏚', name: 'Halfway House', text: 'Collect half the stars in an act.' },
    { id: 'act1', icon: '🏭', name: 'Rustline Restored', text: 'Finish every stop in Act I.' }
  ];
  var BADGE_MAP = {}; BADGES.forEach(function (b) { BADGE_MAP[b.id] = b; });

  function badges(save) { save.unlocks = save.unlocks || {}; return save.unlocks.badges = save.unlocks.badges || []; }
  function give(save, id, out) {
    var list = badges(save);
    if (list.indexOf(id) >= 0 || !BADGE_MAP[id]) return;
    list.push(id); out.push(BADGE_MAP[id]);
  }

  // Count a yard run (for the Tinkerer badge). Returns any new badges.
  function countRun(save) {
    save.stats.runs = (save.stats.runs || 0) + 1;
    var out = [];
    if (save.stats.runs >= 25) give(save, 'tinkerer', out);
    return out;
  }

  /*
   * A job passed. info: { id, score, chapter, firstRun, hints }
   * Call it before SE.save.recordBest so it can compare with the old best.
   * Returns { stars, before, gained, scrap, badges: [...], rankUp: rank|null }.
   */
  function award(save, info) {
    var before = bestStars(save, info.id), now = stars(info.score);
    var tot0 = info.chapter ? chapterStars(save, info.chapter) : { got: 0, max: 0 };
    var all0 = totalStars(save);
    var gained = Math.max(0, now - before);
    var out = [];
    give(save, 'first-job', out);
    if (info.firstRun) { give(save, 'first-try', out); save.stats.cleanStreak = (save.stats.cleanStreak || 0) + 1; }
    else save.stats.cleanStreak = 0;
    if ((save.stats.cleanStreak || 0) >= 3) give(save, 'hat-trick', out);
    if (now >= 3) give(save, 'three-star', out);
    if (!info.hints) give(save, 'own-hands', out);
    if (info.chapter && tot0.max && tot0.got + gained >= tot0.max / 2) give(save, 'halfway', out);
    var r0 = rank(all0.got, all0.max), r1 = rank(all0.got + gained, all0.max);
    return { stars: now, before: before, gained: gained, scrap: gained * SCRAP_PER_STAR, badges: out, rankUp: r1.index > r0.index ? r1 : null };
  }

  // A stop was finished. Returns any new badges.
  function stopFinished(save, chId, stop) {
    var out = [];
    if (stop.kind === 'project') give(save, 'manual', out);
    if (stop.id === 'P5' && chId === 'ch01') give(save, 'moon', out);
    if (chId === 'ch01' && !nextStop(save, chId)) give(save, 'act1', out);
    return out;
  }

  SE.rewards = {
    SCRAP_PER_STAR: SCRAP_PER_STAR, RANKS: RANKS, BADGES: BADGES, BADGE_MAP: BADGE_MAP,
    stars: stars, bestStars: bestStars, starsFor: starsFor, chapterStars: chapterStars, totalStars: totalStars,
    rank: rank, trail: trail, stopDone: stopDone, nextStop: nextStop,
    badges: badges, countRun: countRun, award: award, stopFinished: stopFinished
  };
})(globalThis.SE);

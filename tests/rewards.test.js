'use strict';
// Rewards: stars from scores, the chapter trail, ranks and badges.
const { suite, test, eq, ok } = require('./harness');
const SE = globalThis.SE;
const R = SE.rewards;

suite('rewards: stars and trail', () => {
  test('stars follow the job score', () => {
    eq(R.stars(0), 0); eq(R.stars(null), 0);
    eq(R.stars(40), 1); eq(R.stars(74), 1);
    eq(R.stars(75), 2); eq(R.stars(94), 2);
    eq(R.stars(95), 3); eq(R.stars(100), 3);
  });
  test('the Act I trail has every level, then every project, each with scored jobs', () => {
    const ch = SE.content.chapter('ch01');
    const t = R.trail('ch01');
    eq(t.length, ch.levels.length + ch.projects.length);
    eq(t[0].id, 'H1');
    eq(t[ch.levels.length].kind, 'project');
    t.forEach(s => ok(s.tasks.length > 0, s.id + ' has no scored job'));
    // every scored task of the chapter sits on exactly one stop
    const onTrail = [].concat(...t.map(s => s.tasks)).sort();
    eq(JSON.stringify(onTrail), JSON.stringify(SE.content.scoredTasks('ch01').slice().sort()));
  });
  test('next stop moves along as stops are finished', () => {
    const s = SE.save.fresh();
    eq(R.nextStop(s, 'ch01').id, 'H1');
    SE.save.chapterState(s, 'ch01').levels.H1 = { done: true };
    eq(R.nextStop(s, 'ch01').id, 'H2');
  });
  test('old saves get their stars from best scores', () => {
    const s = SE.save.fresh();
    s.bests['H1.park'] = { score: 96, grade: 'S' };
    eq(R.chapterStars(s, 'ch01').got, 3);
    eq(R.chapterStars(s, 'ch01').max, SE.content.scoredTasks('ch01').length * 3);
  });
});

suite('rewards: award, rank and badges', () => {
  test('a first clean pass gives stars, scrap and the first badges', () => {
    const s = SE.save.fresh();
    const a = R.award(s, { id: 'H1.park', score: 100, chapter: 'ch01', firstRun: true, hints: 0 });
    eq(a.stars, 3); eq(a.gained, 3); eq(a.scrap, 3 * R.SCRAP_PER_STAR);
    const ids = a.badges.map(b => b.id);
    ['first-job', 'first-try', 'three-star', 'own-hands'].forEach(id => ok(ids.indexOf(id) >= 0, 'missing ' + id));
    // a badge is only ever given once
    SE.save.recordBest(s, 'H1.park', 100);
    const b = R.award(s, { id: 'H1.park', score: 100, chapter: 'ch01', firstRun: true, hints: 0 });
    eq(b.gained, 0); eq(b.badges.length, 0);
  });
  test('three first-try passes in a row earn the hat trick; a miss resets it', () => {
    const s = SE.save.fresh();
    R.award(s, { id: 'a', score: 80, firstRun: true, hints: 1 });
    R.award(s, { id: 'b', score: 80, firstRun: false, hints: 1 });
    R.award(s, { id: 'c', score: 80, firstRun: true, hints: 1 });
    ok(R.badges(s).indexOf('hat-trick') < 0, 'too early');
    R.award(s, { id: 'd', score: 80, firstRun: true, hints: 1 });
    const last = R.award(s, { id: 'e', score: 80, firstRun: true, hints: 1 });
    ok(last.badges.some(x => x.id === 'hat-trick'), 'hat trick');
  });
  test('ranks climb with the share of stars', () => {
    eq(R.rank(0, 100).name, 'Drifter');
    eq(R.rank(100, 100).name, 'Chief Engineer');
    ok(R.rank(50, 100).index > R.rank(10, 100).index);
    eq(R.rank(0, 100).next.name, 'Scavenger');
    eq(R.rank(100, 100).next, null);
  });
  test('runs count toward Tinkerer, and finishing every stop gives the act badge', () => {
    const s = SE.save.fresh();
    let got = [];
    for (let i = 0; i < 25; i++) got = got.concat(R.countRun(s));
    ok(got.some(b => b.id === 'tinkerer'), 'tinkerer');
    const st = SE.save.chapterState(s, 'ch01');
    R.trail('ch01').forEach(t => { (t.kind === 'project' ? st.projects : st.levels)[t.id] = { done: true }; });
    const fin = R.stopFinished(s, 'ch01', R.trail('ch01').filter(t => t.id === 'P5')[0]);
    ['manual', 'moon', 'act1'].forEach(id => ok(fin.some(b => b.id === id), 'missing ' + id));
  });
  test('every badge has an icon, a name and a line of text', () => {
    R.BADGES.forEach(b => ok(b.icon && b.name && b.text, b.id));
  });
});

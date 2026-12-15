// The Dovecote Post v0.4.0 — pure-sim smoke tests: route data
// integrity, flip/loose rules, named denials, wrong-cote bounce,
// score/rank, and the seeded depth systems (wind/hawk/seed) on
// synthetic bound routes. Run: node tests/smoke.js
import {
  VERSION, COLOURS, ROUTES, nodeById, junctions, coteFor, createState,
  cloneState, applyFlip, applyLoose, applyRescue, RESCUE_COST,
  deliveredCount, scoreFor, rankFor, tipsFor, graphDistance,
  hawkNodeAt, gustFor, solve, solveTurns,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

check('version is 0.4.0', VERSION === '0.4.0');
check('twelve routes', ROUTES.length === 12);
check('route ids 1..12', ROUTES.map((r) => r.id).join(',') === '1,2,3,4,5,6,7,8,9,10,11,12');

for (const route of ROUTES) {
  const ids = new Set(route.nodes.map((n) => n.id));
  check(`route ${route.id}: node ids unique`, ids.size === route.nodes.length);
  check(`route ${route.id}: every lane lands on a real node`,
    route.nodes.every((n) => n.out.every((o) => ids.has(o))));
  check(`route ${route.id}: junctions have 3-5 lanes`,
    junctions(route).every((j) => j.out.length >= 3 && j.out.length <= 5));
  check(`route ${route.id}: budget = par + 3`, route.budget === route.par + 3);
  // M4 binding map: core 1-4, wind 5-6, hawk 7, both 8, hawk 9,
  // both 10, hawk 11, both 12. Seed & tips bank on every route.
  const expectSys = { 5: ['wind'], 6: ['wind'], 7: ['hawk'], 8: ['wind', 'hawk'],
    9: ['hawk'], 10: ['wind', 'hawk'], 11: ['hawk'], 12: ['wind', 'hawk'] }[route.id] || [];
  check(`route ${route.id}: systems bound ${expectSys.join('+') || 'core'}`,
    JSON.stringify(route.systems ? Object.keys(route.systems).sort() : [])
      === JSON.stringify(expectSys.slice().sort()));
  if (route.systems && route.systems.wind) {
    for (const g of route.systems.wind.gusts) {
      check(`route ${route.id}: gust lane ${g.from}->${g.to} is a real lane, sideways real`,
        nodeById(route, g.from).out.includes(g.to) && !!nodeById(route, g.sideways)
        && g.turns.length >= 2);
    }
  }
  if (route.systems && route.systems.hawk) {
    check(`route ${route.id}: hawk patrol nodes real`,
      route.systems.hawk.patrol.every((id) => !!nodeById(route, id)));
  }
  for (const p of route.pigeons) {
    check(`route ${route.id}: ${p.name} has a matching cote and a finite route`,
      !!coteFor(route, p.colour) && graphDistance(route, p.at, p.colour) < Infinity);
    check(`route ${route.id}: ${p.name} colour is named`, !!COLOURS[p.colour]);
  }
  check(`route ${route.id}: solver certifies par ${route.par}`,
    solveTurns(route) === route.par, solveTurns(route));
}

// M2 structure: three acts, rest beat opens acts II/III, plum in
// play, broken-wire and split-approach compositions present.
{
  const acts = [...new Set(ROUTES.map((r) => r.act))];
  check('three acts', acts.length === 3, acts.join('|'));
  check('rest beat opens act II (par drops)', ROUTES[4].par < ROUTES[3].par,
    `${ROUTES[3].par} -> ${ROUTES[4].par}`);
  check('rest beat opens act III (par drops)', ROUTES[8].par < ROUTES[7].par,
    `${ROUTES[7].par} -> ${ROUTES[8].par}`);
  check('plum Wren joins every 4-bird route',
    ROUTES.filter((r) => r.pigeons.length === 4)
      .every((r) => r.pigeons.some((p) => p.colour === 'plum')));
  const brokenRoutes = ROUTES.filter((r) => junctions(r).some((j) => j.out.length === 3
    && j.id !== 'approach' && !j.id.startsWith('approach')));
  check('broken-wire routes force a cross', brokenRoutes.length >= 3,
    brokenRoutes.map((r) => r.id).join(','));
  check('route 9 splits the approach',
    !!nodeById(ROUTES[8], 'approachA') && !!nodeById(ROUTES[8], 'approachB'));
  check('sawtooth pars', ROUTES.map((r) => r.par).join(',') === '5,6,6,7,6,7,7,8,6,8,9,10',
    ROUTES.map((r) => r.par).join(','));
}

// Flip rules + named denials (free, cost nothing).
{
  const route = ROUTES[0];
  const st = createState(route);
  const j = junctions(route)[0];
  const before = st.arrows[j.id];
  const r = applyFlip(route, st, j.id);
  check('flip rotates arrow to next lane', r.ok && st.arrows[j.id] === (before + 1) % j.out.length);
  check('flip is free (no turn spent)', st.turns === 0 && st.flips === 1);
  check('flip names its destination', r.toName === nodeById(route, r.to).name);
  const plain = route.nodes.find((n) => n.kind === 'perch');
  const d1 = applyFlip(route, st, plain.id);
  check('flip plain perch denied by name', !d1.ok && /plain perch/.test(d1.reason), d1.reason);
  const cote = route.nodes.find((n) => n.kind === 'cote');
  const d2 = applyFlip(route, st, cote.id);
  check('flip cote denied by name', !d2.ok && /cote, not a junction/.test(d2.reason), d2.reason);
  const d3 = applyFlip(route, st, 'no-such-perch');
  check('flip unknown perch denied by name', !d3.ok && /No perch called/.test(d3.reason), d3.reason);
  check('denials cost nothing', st.turns === 0 && st.flips === 1);
}

// Loose advances everyone one hop; wrong cote bounces by name.
{
  const route = ROUTES[0];
  const st = createState(route);
  const r = applyLoose(route, st);
  check('loose costs one turn', r.ok && st.turns === 1);
  check('loose hops every pigeon one lane',
    st.pigeons.map((p) => p.at).join(',') === 'jaR0,jaT1',
    st.pigeons.map((p) => p.at).join(','));
  // Solver line wins at par with rank S.
  const st2 = createState(route);
  for (const a of solve(route)) {
    if (a.type === 'flip') applyFlip(route, st2, a.node);
    else applyLoose(route, st2);
  }
  check('solver line wins route 1 at par', st2.status === 'won' && st2.turns === route.par);
  check('rank S at par', rankFor(route, st2) === 'S');
  check('score positive on win', scoreFor(route, st2) > 1000, scoreFor(route, st2));
  check('tips bank spare turns', tipsFor(route, st2) === route.budget - route.par);
  const d = applyLoose(route, st2);
  check('loose after close denied by name', !d.ok && /round is closed/.test(d.reason), d.reason);
  const dFlip = applyFlip(route, st2, junctions(route)[0].id);
  check('flip after close denied by name', !dFlip.ok && /round is closed/.test(dFlip.reason));
}
// Wrong-cote bounce: drive route 1 to the approach and loose with
// the arrow on red — teal must bounce and be named.
{
  const route = ROUTES[0];
  const st = createState(route);
  // loose, flip both stage-A onward (2 flips each), loose, flip
  // both stage-B onward, loose -> both at approach; arrow = red.
  applyLoose(route, st);
  for (const id of ['jaR0', 'jaT1']) { applyFlip(route, st, id); applyFlip(route, st, id); }
  applyLoose(route, st);
  for (const id of ['jbR0', 'jbT1']) { applyFlip(route, st, id); applyFlip(route, st, id); }
  applyLoose(route, st);
  check('both birds reach the approach', st.pigeons.every((p) => p.at === 'approach'),
    st.pigeons.map((p) => p.at).join(','));
  const r = applyLoose(route, st);
  const bounce = r.events.find((e) => e.type === 'wrong-cote');
  check('wrong cote bounces by name', !!bounce && /not Maren's cote/.test(bounce.reason), bounce && bounce.reason);
  check('bounced bird circles back to approach',
    st.pigeons.find((p) => p.colour === 'teal').at === 'approach');
  check('matching bird delivered', deliveredCount(st) === 1);
}
// Loose-spam loses at budget.
{
  const route = ROUTES[0];
  const st = createState(route);
  while (st.status === 'playing') applyLoose(route, st);
  check('loose-spam loses at budget', st.status === 'lost' && st.turns === route.budget);
  check('no rank on a loss', rankFor(route, st) === null);
  check('no tips on a loss', tipsFor(route, st) === 0);
}

// ---- seeded depth systems on synthetic bound routes ----
function synthetic(systems) {
  return {
    id: 99, name: 'Synthetic', par: 2, budget: 5, systems,
    nodes: [
      { id: 'start', kind: 'start', name: 'Start roof', x: 0, z: 0, out: ['mid'] },
      { id: 'mid', kind: 'perch', name: 'Mid perch', x: 1, z: 0, out: ['coteR'] },
      { id: 'side', kind: 'perch', name: 'Side perch', x: 1, z: 2, out: ['coteR'] },
      { id: 'coteR', kind: 'cote', colour: 'red', name: 'Poppy cote', x: 2, z: 0, out: [] },
    ],
    pigeons: [{ id: 'pR', colour: 'red', name: 'Poppy', at: 'start' }],
  };
}
{
  // Wind: gust on turn 1 blows start->mid sideways to side.
  const route = synthetic({ wind: { gusts: [{ from: 'start', to: 'mid', sideways: 'side', turns: [1] }] } });
  const st = createState(route);
  check('gustFor finds the marked gust', !!gustFor(route, 'start', 'mid', 1));
  check('gustFor ignores other turns', gustFor(route, 'start', 'mid', 2) === null);
  const r = applyLoose(route, st);
  check('wind blows pigeon sideways', st.pigeons[0].at === 'side'
    && r.events[0].type === 'blown' && /gust catches Poppy/.test(r.events[0].reason));
  applyLoose(route, st);
  check('blown bird can still deliver', st.status === 'won');
}
{
  // Hawk: patrol sits on mid on turn 1, elsewhere on turn 2.
  const route = synthetic({ hawk: { patrol: ['mid', 'side'] } });
  const st = createState(route);
  check('hawkNodeAt follows patrol', hawkNodeAt(route, st, 1) === 'mid' && hawkNodeAt(route, st, 2) === 'side');
  const r = applyLoose(route, st);
  check('hawk scares bird back by name', st.pigeons[0].at === 'start'
    && r.events[0].type === 'hawk' && /hawk is on Mid perch/.test(r.events[0].reason));
  applyLoose(route, st);
  check('bird passes once hawk moves on', st.pigeons[0].at === 'mid');
}
{
  // Seed & tips: rescues spend seed, calm suppresses the hawk,
  // extra turn extends the budget; denials are named.
  const route = synthetic({ hawk: { patrol: ['mid'] } });
  const st = createState(route);
  const poor = applyRescue(route, st, 'calm');
  check('rescue without seed denied by name', !poor.ok && /Not enough seed/.test(poor.reason), poor.reason);
  const bogus = applyRescue(route, st, 'teleport');
  check('unknown rescue denied by name', !bogus.ok && /No rescue called/.test(bogus.reason));
  st.seed = 5;
  const calm = applyRescue(route, st, 'calm');
  check('calm rescue spends seed', calm.ok && st.seed === 5 - RESCUE_COST.calm);
  check('calmed hawk does not patrol', hawkNodeAt(route, st, 1) === null);
  applyLoose(route, st);
  check('bird lands safely while hawk calmed', st.pigeons[0].at === 'mid');
  const extra = applyRescue(route, st, 'turn');
  check('extra-turn rescue extends budget', extra.ok && st.budget === 6 && st.seed === 0);
}
{
  // Interaction: a gust can blow a bird INTO the hawk's node, and
  // the hawk rule still applies (wind vs hawk timing).
  const route = synthetic({
    wind: { gusts: [{ from: 'start', to: 'mid', sideways: 'side', turns: [1] }] },
    hawk: { patrol: ['side'] },
  });
  const st = createState(route);
  const r = applyLoose(route, st);
  check('gust into hawk still scares back', st.pigeons[0].at === 'start' && r.events[0].type === 'hawk');
  // Clone independence.
  const c = cloneState(st);
  c.pigeons[0].at = 'mid';
  check('cloneState is independent', st.pigeons[0].at === 'start');
}

// ---- M4 ablations: each bound system changes optimal play ----
{
  const ablate = (route, keep) => {
    const r = structuredClone(route);
    r.systems = keep ? Object.fromEntries(
      Object.entries(r.systems).filter(([k]) => keep.includes(k))) : null;
    if (r.systems && Object.keys(r.systems).length === 0) r.systems = null;
    r.budget = 20;
    return solveTurns(r);
  };
  check('ablation: wind raises route 5 par (6 vs 5 calm)',
    ROUTES[4].par === 6 && ablate(ROUTES[4], null) === 5, ablate(ROUTES[4], null));
  check('ablation: hawk raises route 7 par (7 vs 6 no hawk)',
    ROUTES[6].par === 7 && ablate(ROUTES[6], null) === 6, ablate(ROUTES[6], null));
  check('ablation: wind+hawk raise route 12 par (10 vs 9 bare)',
    ROUTES[11].par === 10 && ablate(ROUTES[11], null) === 9, ablate(ROUTES[11], null));
  check('ablation: route 8 either system alone still binds (par 8)',
    ablate(ROUTES[7], ['wind']) === 8 && ablate(ROUTES[7], ['hawk']) === 8,
    `${ablate(ROUTES[7], ['wind'])}/${ablate(ROUTES[7], ['hawk'])}`);
  // Solver line on the hawk teach route eats a scare (waiting is
  // optimal); on the wind teach route it re-routes to dodge the gust.
  const eventsOf = (route) => {
    const st = createState(route); const types = [];
    for (const a of solve(route)) {
      if (a.type === 'flip') applyFlip(route, st, a.node);
      else { applyLoose(route, st); types.push(...st.lastEvents.map((e) => e.type)); }
    }
    return types;
  };
  check('route 7 optimal line waits out the hawk (scare event)',
    eventsOf(ROUTES[6]).includes('hawk'));
  check('route 5 optimal line dodges the gust (no blown event)',
    !eventsOf(ROUTES[4]).includes('blown'));
  // Seed rescues on real routes: named denials + calm timing.
  const st1 = createState(ROUTES[0]); st1.seed = 9;
  const noHawk = applyRescue(ROUTES[0], st1, 'calm');
  check('calm on a hawk-free route denied by name',
    !noHawk.ok && /No hawk patrols/.test(noHawk.reason) && st1.seed === 9);
  const st7 = createState(ROUTES[6]); st7.seed = 9;
  check('calm spends seed on hawk route',
    applyRescue(ROUTES[6], st7, 'calm').ok && st7.seed === 7);
  const again = applyRescue(ROUTES[6], st7, 'calm');
  check('double calm denied by name', !again.ok && /already calmed/.test(again.reason));
  check('hawk hidden while calmed, back next turn',
    hawkNodeAt(ROUTES[6], st7, 1) === null);
  applyLoose(ROUTES[6], st7);
  check('calm lasts exactly one Loose', hawkNodeAt(ROUTES[6], st7, 2) === 'approach');
}

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

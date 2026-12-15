// The Dovecote Post v0.2.0 — bot gates. The solver line must win
// every route at par; random (seeded, flips + loose), greedy
// advance, greedy shortest-flip, same-flip-repeat, loose-spam and
// no-input bots must fail every route. Flips are free, so routes
// are built so blundering is dear: wrong lanes fly home, and
// several junction arrows must be right on the same Loose.
// Run: node tests/bot.js
import {
  ROUTES, createState, cloneState, applyFlip, applyLoose, junctions,
  graphDistance, solve,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

for (const route of ROUTES) {
  const J = junctions(route);
  // Solver wins at par.
  {
    const st = createState(route);
    const line = solve(route);
    check(`route ${route.id}: solver finds a line`, Array.isArray(line));
    let legal = true;
    for (const a of line) {
      const r = a.type === 'flip' ? applyFlip(route, st, a.node) : applyLoose(route, st);
      if (!r.ok) legal = false;
    }
    check(`route ${route.id}: solver wins at par ${route.par}`,
      legal && st.status === 'won' && st.turns === route.par,
      `${st.status} in ${st.turns}`);
    console.log(`  route ${route.id} solver: ${st.turns} turns, ${st.flips} flips`);
  }
  // Random bot: uniform over flip-a-junction + loose, 500 seeded
  // trials. Denials are free, so cap iterations.
  {
    let wins = 0;
    const rand = rng(20261215 + route.id);
    for (let t = 0; t < 500; t++) {
      const st = createState(route);
      let guard = 0;
      while (st.status === 'playing' && guard++ < 300) {
        const a = Math.floor(rand() * (J.length + 1));
        if (a === J.length) applyLoose(route, st);
        else applyFlip(route, st, J[a].id);
      }
      if (st.status === 'won') wins++;
    }
    check(`route ${route.id}: random bot 0/500`, wins === 0, wins);
  }
  // Greedy advance: loose whenever any bird gets closer to its
  // cote (graph distance) or delivers; otherwise flip junction 1.
  {
    const st = createState(route);
    let guard = 0;
    while (st.status === 'playing' && guard++ < 300) {
      const probe = cloneState(st);
      const before = st.pigeons.map((p) => (p.delivered ? 0 : graphDistance(route, p.at, p.colour)));
      applyLoose(route, probe);
      const advances = probe.pigeons.some((p, i) =>
        (p.delivered && !st.pigeons[i].delivered)
        || (!p.delivered && graphDistance(route, p.at, p.colour) < before[i]));
      if (advances) applyLoose(route, st);
      else applyFlip(route, st, J[0].id);
    }
    check(`route ${route.id}: greedy-advance fails`, st.status !== 'won', st.status);
  }
  // Greedy shortest-flip: each turn, flip the junction under the
  // first undelivered bird once toward its shortest lane, then
  // loose the whole flock. One flip is never the whole plan.
  {
    const st = createState(route);
    let guard = 0;
    while (st.status === 'playing' && guard++ < 300) {
      const p = st.pigeons.find((x) => !x.delivered);
      const node = route.nodes.find((n) => n.id === p.at);
      if (node.kind === 'junction') {
        const cur = node.out[st.arrows[node.id]];
        const best = Math.min(...node.out.map((o) => graphDistance(route, o, p.colour)));
        if (graphDistance(route, cur, p.colour) > best) applyFlip(route, st, node.id);
      }
      applyLoose(route, st);
    }
    check(`route ${route.id}: greedy shortest-flip fails`, st.status !== 'won', st.status);
  }
  // Same-flip-repeat: flip one junction every turn, then loose.
  {
    let wins = 0;
    for (const j of J) {
      const st = createState(route);
      let guard = 0;
      while (st.status === 'playing' && guard++ < 300) {
        applyFlip(route, st, j.id);
        applyLoose(route, st);
      }
      if (st.status === 'won') wins++;
    }
    check(`route ${route.id}: same-flip bots all fail`, wins === 0, wins);
  }
  // Loose-spam: never flip.
  {
    const st = createState(route);
    while (st.status === 'playing') applyLoose(route, st);
    check(`route ${route.id}: loose-spam fails`, st.status === 'lost', st.status);
  }
  // No-input: nothing delivered, round still open.
  {
    const st = createState(route);
    check(`route ${route.id}: no-input never wins`,
      st.status === 'playing' && st.pigeons.every((p) => !p.delivered));
  }
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

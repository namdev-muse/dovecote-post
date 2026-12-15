// The Dovecote Post v0.1.0 — pure simulation. No DOM, no canvas,
// no Math.random: the same flips always fly the same route.
//
// One readable verb: flip a junction perch. Pigeons carrying
// letters wait on rooftop nodes; every junction perch carries a
// direction arrow pointing along one of its outgoing lanes.
// Flipping a junction rotates its arrow to the next lane and is
// FREE. Pressing Loose advances every undelivered pigeon one hop
// along its current node's outgoing lane and costs ONE turn.
// Win: every pigeon delivered to its matching-colour cote within
// the turn budget. A pigeon that arrives at the wrong cote is
// refused by name and circles back to the node it came from (the
// turn is spent). Arrows show only where a lane points now —
// never which flips to make (no oracle).
//
// Depth systems are seeded at M1: defined and unit-tested here,
// locked in the UI as "?" chips (sealed pages), binding at M4.
//   (a) Wind — marked gust lanes: on named turns a pigeon flying
//       a gust lane is blown sideways to a named node instead.
//   (b) Hawk — a patrol node that moves each turn; a pigeon that
//       lands where the hawk sits is scared back to its last node.
//   (c) Seed & tips — fast delivery earns tips that bank as seed;
//       seed buys a rescue: calm the hawk for a turn, or one
//       extra turn before the dawn bell.
// They interact when bound: a gust can blow a pigeon clear of the
// hawk or straight into it, waiting out the hawk costs the turns
// tips price, and seed rescues are bought with yesterday's speed.

export const VERSION = '0.1.0';

export const COLOURS = {
  red:   { name: 'poppy-red',  hex: '#c0392b' },
  teal:  { name: 'teal',       hex: '#17808a' },
  amber: { name: 'amber',      hex: '#d98a1f' },
  plum:  { name: 'plum',       hex: '#7d3c6e' },
};

// Node kinds: 'start' (pigeon waits, one lane out), 'perch' (one
// lane out), 'junction' (several lanes, arrow picks one), 'cote'
// (terminal; colour must match the pigeon's satchel).
// Positions are rooftop coordinates (x east, z south) for the view.
// Pars are TURNS (Loose presses), certified in tests by an exact
// Dijkstra solver over switch states + pigeon positions, searching
// through applyFlip/applyLoose themselves (flips cost 0 turns but
// are counted so the solver prefers fewer). Budget = par + 3.
// Route builder: each pigeon flies start -> junction stages ->
// shared approach junction -> its cote. Junction exits are
// [home lane, cross lane, onward lane, home lane]: a wrong arrow
// sends a pigeon on the long flight home to its start roof (or
// across to another bird's row), so a careless Loose costs several
// turns — while a player who reads the destination labels flips
// for free and loses nothing. The approach perch serves whoever
// arrives: birds for other cotes bounce back to it, so deliveries
// are sequenced flip by flip.
function buildRoute({ id, name, par, hint, birds, stages = 2, stagger = false }) {
  // birds: [{colour, name, startName, z, perchNames:[...]}]
  const nodes = [];
  const add = (n) => { nodes.push(n); return n; };
  const stageX = stages === 3 ? [-5.6, -3.1, -0.6] : [-4.8, -1.6];
  const stageTag = ['a', 'b', 'c'];
  birds.forEach((b, i) => {
    b.tag = b.colour[0].toUpperCase() + i;
  });
  birds.forEach((b, i) => {
    const tag = b.tag;
    const other = birds[(i + 1) % birds.length];
    add({ id: `start${tag}`, kind: 'start', name: b.startName, x: -7.9, z: b.z, out: [`j${stageTag[0]}${tag}`] });
    for (let sIdx = 0; sIdx < stages; sIdx++) {
      const st = stageTag[sIdx];
      const onward = sIdx + 1 < stages ? `j${stageTag[sIdx + 1]}${tag}` : 'approach';
      add({ id: `j${st}${tag}`, kind: 'junction', name: b.perchNames[sIdx],
        x: stageX[sIdx], z: b.z, arrow: 0,
        out: [`home${st}${tag}`, `cross${st}${tag}`, onward, `home2${st}${tag}`] });
      add({ id: `home${st}${tag}`, kind: 'perch', name: `Home to ${b.startName}`,
        x: stageX[sIdx] - 1.25, z: b.z + 1.05, out: [`start${tag}`] });
      add({ id: `home2${st}${tag}`, kind: 'perch', name: `Home to ${b.startName}`,
        x: stageX[sIdx] - 1.25, z: b.z - 1.05, out: [`start${tag}`] });
      add({ id: `cross${st}${tag}`, kind: 'perch', name: `Cross to ${other.perchNames[sIdx]}`,
        x: stageX[sIdx], z: (b.z + other.z) / 2, out: [`j${st}${other.tag}`] });
    }
  });
  const coteOuts = birds.map((b) => `cote${b.tag}`);
  add({ id: 'approach', kind: 'junction', name: 'Dovecote approach',
    x: stages === 3 ? 2.3 : 2.2, z: 0, arrow: 0, out: [...coteOuts, 'homeApproach'] });
  add({ id: 'homeApproach', kind: 'perch', name: `Home to ${birds[0].startName}`,
    x: stages === 3 ? 0.9 : 0.4, z: 0, out: [`start${birds[0].tag}`] });
  birds.forEach((b) => {
    add({ id: `cote${b.tag}`, kind: 'cote', colour: b.colour,
      name: `${COLOURS[b.colour].name[0].toUpperCase()}${COLOURS[b.colour].name.slice(1)} cote`,
      x: 5.9, z: b.z, out: [] });
  });
  return {
    id, name, act: 'Dawn over the village', par, budget: par + 3,
    systems: null, hint, nodes,
    pigeons: birds.map((b, i) => ({
      id: `p${b.tag}`, colour: b.colour, name: b.name,
      at: stagger && i === 0 ? `j${stageTag[0]}${b.tag}` : `start${b.tag}`,
    })),
  };
}

export const ROUTES = [
  buildRoute({
    id: 1, name: 'First Post', par: 5,
    hint: 'Flip a junction perch to swing its arrow to the lane you want, then Loose! — every pigeon hops one lane. Wrong lanes fly home; a wrong cote circles back.',
    birds: [
      { colour: 'red', name: 'Poppy', startName: 'Baker\'s roof', z: 2.7, perchNames: ['Chimney perch', 'Laundry perch'] },
      { colour: 'teal', name: 'Maren', startName: 'Chandler\'s roof', z: -2.7, perchNames: ['Gable perch', 'Awning perch'] },
    ],
  }),
  buildRoute({
    id: 2, name: 'Market Morning', par: 6, stages: 2,
    hint: 'Three letters, three rows of perches, one approach. The arrow serves whoever arrives — flip it between Looses, and mind who bounces.',
    birds: [
      { colour: 'red', name: 'Poppy', startName: 'Baker\'s roof', z: 3.6, perchNames: ['Chimney perch', 'Laundry perch', 'Tower perch'] },
      { colour: 'teal', name: 'Maren', startName: 'Chandler\'s roof', z: 0, perchNames: ['Bell-frame perch', 'Awning perch', 'Chapel perch'] },
      { colour: 'amber', name: 'Bram', startName: 'Cooper\'s roof', z: -3.6, perchNames: ['Gable perch', 'Orchard perch', 'Vine perch'] },
    ],
  }),
  buildRoute({
    id: 3, name: 'The Long Round', par: 6, stages: 3, stagger: true,
    hint: 'Poppy is already out on the chimney perch, a hop ahead of the others. Read every arrow twice — cross lanes swap birds between rows.',
    birds: [
      { colour: 'red', name: 'Poppy', startName: 'Baker\'s roof', z: 3.6, perchNames: ['Mill perch', 'Tower perch', 'Spire perch'] },
      { colour: 'amber', name: 'Bram', startName: 'Cooper\'s roof', z: 0, perchNames: ['Bell-frame perch', 'Chapel perch', 'Vine perch'] },
      { colour: 'teal', name: 'Maren', startName: 'Chandler\'s roof', z: -3.6, perchNames: ['Gable perch', 'Awning perch', 'Orchard perch'] },
    ],
  }),
];

export function nodeById(route, id) {
  return route.nodes.find((n) => n.id === id) || null;
}
export function junctions(route) {
  return route.nodes.filter((n) => n.kind === 'junction');
}
export function coteFor(route, colour) {
  return route.nodes.find((n) => n.kind === 'cote' && n.colour === colour) || null;
}

// ---- state -------------------------------------------------------
export function createState(route) {
  const arrows = {};
  for (const j of junctions(route)) arrows[j.id] = j.arrow || 0;
  return {
    routeId: route.id,
    arrows,
    pigeons: route.pigeons.map((p) => ({
      id: p.id, colour: p.colour, name: p.name, at: p.at, delivered: false,
    })),
    turns: 0,
    flips: 0,
    budget: route.budget,
    status: 'playing', // 'playing' | 'won' | 'lost'
    seed: 0,
    hawkCalmTurns: 0,
    lastEvents: [],
  };
}

export function cloneState(st) {
  return {
    ...st,
    arrows: { ...st.arrows },
    pigeons: st.pigeons.map((p) => ({ ...p })),
    lastEvents: st.lastEvents.slice(),
  };
}

export function deliveredCount(st) {
  return st.pigeons.filter((p) => p.delivered).length;
}

// The lane a pigeon on `nodeId` would take right now (null if none).
export function outgoing(route, st, nodeId) {
  const node = nodeById(route, nodeId);
  if (!node || node.out.length === 0) return null;
  if (node.kind === 'junction') return node.out[st.arrows[node.id] % node.out.length];
  return node.out[0];
}

// ---- actions -----------------------------------------------------
// Flip a junction's arrow to its next lane. Free (no turn).
// Named denials cost nothing.
export function applyFlip(route, st, nodeId) {
  if (st.status !== 'playing') {
    return { ok: false, reason: 'The round is closed — restage to fly it again.' };
  }
  const node = nodeById(route, nodeId);
  if (!node) return { ok: false, reason: `No perch called ${nodeId} on this round.` };
  if (node.kind === 'cote') {
    return { ok: false, reason: `${node.name} is a cote, not a junction — its door does not turn.` };
  }
  if (node.kind !== 'junction') {
    return { ok: false, reason: `${node.name} is a plain perch — only junction perches flip.` };
  }
  st.arrows[node.id] = (st.arrows[node.id] + 1) % node.out.length;
  st.flips += 1;
  const dest = nodeById(route, node.out[st.arrows[node.id]]);
  st.lastEvents = [{ type: 'flip', node: node.id, to: dest.id }];
  return { ok: true, node: node.id, to: dest.id, toName: dest.name };
}

// Hawk patrol node for a given turn number (1-based Loose count),
// or null when the hawk system is not bound / is calmed.
export function hawkNodeAt(route, st, turn) {
  const sys = route.systems && route.systems.hawk;
  if (!sys || !sys.patrol || sys.patrol.length === 0) return null;
  if (st && st.hawkCalmTurns > 0) return null;
  return sys.patrol[(turn - 1) % sys.patrol.length];
}

// Gust that catches a pigeon flying lane from->to on `turn`, or null.
export function gustFor(route, from, to, turn) {
  const sys = route.systems && route.systems.wind;
  if (!sys || !sys.gusts) return null;
  return sys.gusts.find((g) => g.from === from && g.to === to
    && g.turns.includes(turn)) || null;
}

// Loose! Every undelivered pigeon hops one lane. Costs one turn.
// Events describe each hop for the view (flight arcs, bounces).
export function applyLoose(route, st) {
  if (st.status !== 'playing') {
    return { ok: false, reason: 'The round is closed — restage to fly it again.' };
  }
  if (st.pigeons.every((p) => p.delivered)) {
    return { ok: false, reason: 'No pigeons out — every letter is already home.' };
  }
  st.turns += 1;
  const turn = st.turns;
  const hawkAt = hawkNodeAt(route, st, turn);
  const events = [];
  for (const p of st.pigeons) {
    if (p.delivered) continue;
    const from = p.at;
    const to = outgoing(route, st, from);
    if (!to) {
      events.push({ type: 'stuck', pigeon: p.id, from, reason: `${p.name} has no lane out of ${nodeById(route, from).name}.` });
      continue;
    }
    let dest = to;
    let blown = null;
    const gust = gustFor(route, from, to, turn);
    if (gust) { blown = gust.sideways; dest = gust.sideways; }
    const destNode = nodeById(route, dest);
    if (hawkAt && dest === hawkAt) {
      events.push({
        type: 'hawk', pigeon: p.id, from, to: dest,
        reason: `The hawk is on ${destNode.name} — ${p.name} wheels back!`,
      });
      continue; // scared back: stays at `from`
    }
    if (destNode.kind === 'cote') {
      if (destNode.colour === p.colour) {
        p.at = dest; p.delivered = true;
        events.push({ type: 'delivered', pigeon: p.id, from, to: dest, blown });
      } else {
        events.push({
          type: 'wrong-cote', pigeon: p.id, from, to: dest, blown,
          reason: `${destNode.name} is not ${p.name}'s cote — she circles back to ${nodeById(route, from).name}.`,
        });
        // circles back: stays at `from`
      }
    } else {
      p.at = dest;
      events.push({ type: blown ? 'blown' : 'hop', pigeon: p.id, from, to: dest, blown,
        reason: blown ? `A gust catches ${p.name} — blown sideways to ${destNode.name}!` : undefined });
    }
  }
  if (st.hawkCalmTurns > 0) st.hawkCalmTurns -= 1;
  st.lastEvents = events;
  if (st.pigeons.every((p) => p.delivered)) {
    st.status = 'won';
  } else if (st.turns >= st.budget) {
    st.status = 'lost';
  }
  return { ok: true, events, status: st.status };
}

// Seed rescue (M4 system, defined + tested at M1): spend banked
// seed to calm the hawk for one turn, or buy one extra turn.
export const RESCUE_COST = { calm: 2, turn: 3 };
export function applyRescue(route, st, kind) {
  if (st.status !== 'playing') {
    return { ok: false, reason: 'The round is closed — no rescues after the bell.' };
  }
  if (!Object.prototype.hasOwnProperty.call(RESCUE_COST, kind)) {
    return { ok: false, reason: `No rescue called ${kind} in the post book.` };
  }
  const cost = RESCUE_COST[kind];
  if (st.seed < cost) {
    return { ok: false, reason: `Not enough seed — that rescue costs ${cost}, the tin holds ${st.seed}.` };
  }
  st.seed -= cost;
  if (kind === 'calm') st.hawkCalmTurns += 1;
  if (kind === 'turn') st.budget += 1;
  st.lastEvents = [{ type: 'rescue', kind }];
  return { ok: true, kind };
}

// Tips: spare turns on a win bank as seed (fast rounds feed the tin).
export function tipsFor(route, st) {
  if (st.status !== 'won') return 0;
  return Math.max(0, st.budget - st.turns);
}

export function scoreFor(route, st) {
  if (st.status !== 'won') return deliveredCount(st) * 200;
  const spare = Math.max(0, st.budget - st.turns);
  return 1000 + spare * 150 + deliveredCount(st) * 100 - Math.min(200, st.flips * 5);
}

export function rankFor(route, st) {
  if (st.status !== 'won') return null;
  if (st.turns <= route.par) return 'S';
  if (st.turns <= route.par + 1) return 'A';
  return 'B';
}

// Graph distance (lanes) from a node to a colour's cote, ignoring
// arrows — used by greedy bots and labels, never shown as a hint.
export function graphDistance(route, fromId, colour) {
  const cote = coteFor(route, colour);
  if (!cote) return Infinity;
  if (fromId === cote.id) return 0;
  const seen = new Map([[fromId, 0]]);
  const queue = [fromId];
  while (queue.length) {
    const cur = queue.shift();
    const node = nodeById(route, cur);
    for (const nxt of node.out) {
      if (!seen.has(nxt)) {
        seen.set(nxt, seen.get(cur) + 1);
        if (nxt === cote.id) return seen.get(nxt);
        queue.push(nxt);
      }
    }
  }
  return Infinity;
}

// ---- exact solver ------------------------------------------------
// Flips are free, so before every Loose the player can reach ANY
// arrow configuration — but only the arrows of junctions a pigeon
// is standing on can change that Loose. The exact search is a
// breadth-first sweep by turns over (pigeon positions, delivered,
// arrows), whose transitions enumerate every arrow setting of the
// occupied junctions and apply one Loose through applyLoose
// itself; within a turn layer the flip-leanest line to each state
// is kept. Returns [{type:'flip',node}|{type:'loose'}] turn-optimal
// then flip-lean, or null if unwinnable within maxTurns.
export function solve(route, maxTurns = route.budget) {
  const js = junctions(route);
  const start = createState(route);
  const key = (st) => st.pigeons.map((p) => (p.delivered ? '\u2713' : p.at)).join(',')
    + '|' + js.map((j) => st.arrows[j.id]).join(',');
  let frontier = new Map([[key(start), { st: start, flips: 0, line: [] }]]);
  const seenAtTurn = new Map([[key(start), 0]]);
  for (let turn = 1; turn <= maxTurns; turn++) {
    const nextLayer = new Map();
    let bestGoal = null;
    for (const { st, flips, line } of frontier.values()) {
      const occupied = js.filter((j) => st.pigeons.some((p) => !p.delivered && p.at === j.id));
      const combos = [];
      (function build(i, acc) {
        if (i === occupied.length) { combos.push(acc.slice()); return; }
        for (let a = 0; a < occupied[i].out.length; a++) { acc.push(a); build(i + 1, acc); acc.pop(); }
      })(0, []);
      for (const combo of combos) {
        const next = cloneState(st);
        let addFlips = 0;
        const flipActions = [];
        occupied.forEach((j, i) => {
          const n = (combo[i] - next.arrows[j.id] + j.out.length) % j.out.length;
          addFlips += n;
          for (let f = 0; f < n; f++) flipActions.push({ type: 'flip', node: j.id });
          next.arrows[j.id] = combo[i];
        });
        next.flips += addFlips;
        const r = applyLoose(route, next);
        if (!r.ok || next.status === 'lost') continue;
        const totalFlips = flips + addFlips;
        const nextLine = [...line, ...flipActions, { type: 'loose' }];
        if (next.status === 'won') {
          if (!bestGoal || totalFlips < bestGoal.flips) bestGoal = { flips: totalFlips, line: nextLine };
          continue;
        }
        const k = key(next);
        if (seenAtTurn.has(k) && seenAtTurn.get(k) < turn) continue;
        const existing = nextLayer.get(k);
        if (!existing || totalFlips < existing.flips) {
          nextLayer.set(k, { st: next, flips: totalFlips, line: nextLine });
        }
      }
    }
    if (bestGoal) return bestGoal.line;
    for (const k of nextLayer.keys()) if (!seenAtTurn.has(k)) seenAtTurn.set(k, turn);
    frontier = nextLayer;
    if (frontier.size === 0) return null;
  }
  return null;
}

export function solveTurns(route) {
  const line = solve(route);
  return line ? line.filter((a) => a.type === 'loose').length : null;
}

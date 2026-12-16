// The Dovecote Post v0.5.0 — pure simulation. No DOM, no canvas,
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
// Depth systems bind at M4 (seeded + unit-tested at M1): wind
// routes 5/6, hawk routes 7/9/11, wind+hawk combined 8/10/12,
// seed & tips bank on every route. Telegraphs in the view name
// the next turn's gust/hawk perch — preview, never an oracle.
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

export const VERSION = '0.5.0';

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
function buildRoute({ id, name, act = 'Dawn over the village', par, hint, birds,
  stages = 2, stagger = false, broken = [], splitApproach = false, systems = null }) {
  // birds: [{colour, name, startName, z, perchNames:[...],
  //          startStage (0 roof, 1..stages junction), arrows:[..]}]
  // broken: ['birdIdx:stageIdx'] — that junction's onward wire is
  // down, so the bird MUST cross to the next row to get through.
  // splitApproach: two approach perches serve alternate birds, so
  // deliveries run in parallel instead of one shared queue.
  const nodes = [];
  const add = (n) => { nodes.push(n); return n; };
  const stageX = stages === 3 ? [-5.6, -3.1, -0.6] : [-4.8, -1.6];
  const stageTag = ['a', 'b', 'c'];
  const approachId = (i) => splitApproach ? `approach${i % 2 === 0 ? 'A' : 'B'}` : 'approach';
  birds.forEach((b, i) => { b.tag = b.colour[0].toUpperCase() + i; });
  birds.forEach((b, i) => {
    const tag = b.tag;
    const other = birds[(i + 1) % birds.length];
    add({ id: `start${tag}`, kind: 'start', name: b.startName, x: -7.9, z: b.z, out: [`j${stageTag[0]}${tag}`] });
    for (let sIdx = 0; sIdx < stages; sIdx++) {
      const st = stageTag[sIdx];
      const onward = sIdx + 1 < stages ? `j${stageTag[sIdx + 1]}${tag}` : approachId(i);
      const isBroken = broken.includes(`${i}:${sIdx}`);
      add({ id: `j${st}${tag}`, kind: 'junction', name: b.perchNames[sIdx],
        x: stageX[sIdx], z: b.z, arrow: (b.arrows && b.arrows[sIdx]) || 0,
        out: isBroken
          ? [`home${st}${tag}`, `cross${st}${tag}`, `home2${st}${tag}`]
          : [`home${st}${tag}`, `cross${st}${tag}`, onward, `home2${st}${tag}`] });
      add({ id: `home${st}${tag}`, kind: 'perch', name: `Home to ${b.startName}`,
        x: stageX[sIdx] - 1.25, z: b.z + 1.05, out: [`start${tag}`] });
      add({ id: `home2${st}${tag}`, kind: 'perch', name: `Home to ${b.startName}`,
        x: stageX[sIdx] - 1.25, z: b.z - 1.05, out: [`start${tag}`] });
      add({ id: `cross${st}${tag}`, kind: 'perch', name: `Cross to ${other.perchNames[sIdx]}`,
        x: stageX[sIdx], z: (b.z + other.z) / 2, out: [`j${st}${other.tag}`] });
    }
  });
  const groups = splitApproach
    ? [birds.filter((_, i) => i % 2 === 0), birds.filter((_, i) => i % 2 === 1)]
    : [birds];
  groups.forEach((group, gi) => {
    const aid = splitApproach ? `approach${gi === 0 ? 'A' : 'B'}` : 'approach';
    const z = group.reduce((sum, b) => sum + b.z, 0) / group.length;
    add({ id: aid, kind: 'junction',
      name: splitApproach ? (z >= 0 ? 'Sunrise approach' : 'Shady approach') : 'Dovecote approach',
      x: stages === 3 ? 2.3 : 2.2, z, arrow: 0,
      out: [...group.map((b) => `cote${b.tag}`), `home${aid[0].toUpperCase()}${aid.slice(1)}`] });
    add({ id: `home${aid[0].toUpperCase()}${aid.slice(1)}`, kind: 'perch',
      name: `Home to ${group[0].startName}`,
      x: stages === 3 ? 0.9 : 0.4, z, out: [`start${group[0].tag}`] });
  });
  birds.forEach((b) => {
    add({ id: `cote${b.tag}`, kind: 'cote', colour: b.colour,
      name: `${COLOURS[b.colour].name[0].toUpperCase()}${COLOURS[b.colour].name.slice(1)} cote`,
      x: 5.9, z: b.z, out: [] });
  });
  return {
    id, name, act, par, budget: par + 3,
    systems, hint, nodes,
    pigeons: birds.map((b, i) => ({
      id: `p${b.tag}`, colour: b.colour, name: b.name,
      at: (b.startStage || (stagger && i === 0 ? 1 : 0)) > 0
        ? `j${stageTag[(b.startStage || 1) - 1]}${b.tag}` : `start${b.tag}`,
    })),
  };
}

const B = (colour, name, startName, z, perchNames, extra = {}) =>
  ({ colour, name, startName, z, perchNames, ...extra });

export const ROUTES = [
  // ---- Act I: Dawn over the village ----
  buildRoute({
    id: 1, name: 'First Post', par: 5,
    hint: 'Flip a junction perch to swing its arrow to the lane you want, then Loose! — every pigeon hops one lane. Wrong lanes fly home; a wrong cote circles back.',
    birds: [
      B('red', 'Poppy', "Baker's roof", 2.7, ['Chimney perch', 'Laundry perch']),
      B('teal', 'Maren', "Chandler's roof", -2.7, ['Gable perch', 'Awning perch']),
    ],
  }),
  buildRoute({
    id: 2, name: 'Market Morning', par: 6, stages: 2,
    hint: 'Three letters, three rows of perches, one approach. The arrow serves whoever arrives — flip it between Looses, and mind who bounces.',
    birds: [
      B('red', 'Poppy', "Baker's roof", 3.6, ['Chimney perch', 'Laundry perch', 'Tower perch']),
      B('teal', 'Maren', "Chandler's roof", 0, ['Bell-frame perch', 'Awning perch', 'Chapel perch']),
      B('amber', 'Bram', "Cooper's roof", -3.6, ['Gable perch', 'Orchard perch', 'Vine perch']),
    ],
  }),
  buildRoute({
    id: 3, name: 'The Long Round', par: 6, stages: 3, stagger: true,
    hint: 'Poppy is already out on the chimney perch, a hop ahead of the others. Read every arrow twice — cross lanes swap birds between rows.',
    birds: [
      B('red', 'Poppy', "Baker's roof", 3.6, ['Mill perch', 'Tower perch', 'Spire perch']),
      B('amber', 'Bram', "Cooper's roof", 0, ['Bell-frame perch', 'Chapel perch', 'Vine perch']),
      B('teal', 'Maren', "Chandler's roof", -3.6, ['Gable perch', 'Awning perch', 'Orchard perch']),
    ],
  }),
  buildRoute({
    id: 4, name: 'Four Satchels', par: 7, stages: 2,
    hint: 'Wren joins the round in plum — four letters, one approach, and a queue at the dovecote. Sequence the approach arrow bird by bird.',
    birds: [
      B('red', 'Poppy', "Baker's roof", 4.8, ['Chimney perch', 'Laundry perch']),
      B('teal', 'Maren', "Chandler's roof", 1.6, ['Gable perch', 'Awning perch']),
      B('amber', 'Bram', "Cooper's roof", -1.6, ['Orchard perch', 'Vine perch']),
      B('plum', 'Wren', "Weaver's roof", -4.8, ['Loom perch', 'Dye-yard perch']),
    ],
  }),
  // ---- Act II: Market bells (rest beat opens the act) ----
  buildRoute({
    id: 5, name: 'Gusts over the Chapel', act: 'Market bells', par: 6, stages: 2,
    systems: { wind: { gusts: [{ from: 'jbR0', to: 'approach', sideways: 'crossbR0', turns: [2, 5, 8] }] } },
    hint: 'New page: WIND. The teal-ribboned lane from the tower perch gusts on turns 2, 5 and 8 — a bird flying it then is blown sideways onto the cross perch. Cross her yourself first, or ride the gust and pay for it.',
    birds: [
      B('red', 'Poppy', "Miller's roof", 3.6, ['Chapel perch', 'Tower perch'], { startStage: 1, arrows: [2, 0] }),
      B('teal', 'Maren', "Smith's roof", 0, ['Forge perch', 'Bell-frame perch'], { arrows: [0, 1] }),
      B('amber', 'Bram', "Tailor's roof", -3.6, ['Button perch', 'Vine perch'], { arrows: [0, 1] }),
    ],
  }),
  buildRoute({
    id: 6, name: 'The Broken Wire', act: 'Market bells', par: 7, stages: 2,
    broken: ['0:1'],
    systems: { wind: { gusts: [{ from: 'jbT1', to: 'approach', sideways: 'crossbT1', turns: [3, 6, 9] }] } },
    hint: "The onward wire from Poppy's laundry perch is down, so she must cross rows — and Maren's awning lane gusts on turns 3, 6 and 9. The cross road and the gust road are the same road today; mind the turn you take it.",
    birds: [
      B('red', 'Poppy', "Baker's roof", 3.6, ['Chimney perch', 'Laundry perch']),
      B('teal', 'Maren', "Chandler's roof", 0, ['Gable perch', 'Awning perch']),
      B('amber', 'Bram', "Cooper's roof", -3.6, ['Orchard perch', 'Vine perch']),
    ],
  }),
  buildRoute({
    id: 7, name: 'Two Already Out', act: 'Market bells', par: 7, stages: 2,
    systems: { hawk: { patrol: ['jaR0', 'approach', 'jbR0'] } },
    hint: 'New page: the HAWK. It patrols kiln perch → dovecote approach → glaze perch, one perch a turn, and scares back any bird that lands on it. It sits on the approach on turns 2, 5 and 8 — or spend 2 seed to calm it for a turn.',
    birds: [
      B('red', 'Poppy', "Potter's roof", 4.8, ['Kiln perch', 'Glaze perch'], { startStage: 1 }),
      B('amber', 'Bram', "Cooper's roof", 1.6, ['Orchard perch', 'Vine perch']),
      B('teal', 'Maren', "Chandler's roof", -1.6, ['Gable perch', 'Awning perch']),
      B('plum', 'Wren', "Weaver's roof", -4.8, ['Loom perch', 'Dye-yard perch'], { startStage: 1 }),
    ],
  }),
  buildRoute({
    id: 8, name: 'Crossed Wires', act: 'Market bells', par: 8, stages: 3,
    broken: ['1:0'],
    systems: {
      wind: { gusts: [{ from: 'jbR0', to: 'jcR0', sideways: 'crossbR0', turns: [3, 6, 9] }] },
      hawk: { patrol: ['jaR0', 'approach', 'jbR0'] },
    },
    hint: "Wind and hawk together: Poppy's tower lane gusts sideways on turns 3, 6 and 9 while the hawk works mill perch → approach → tower perch. Waiting out one costs turns the other prices — Bram's broken wire still forces his cross.",
    birds: [
      B('red', 'Poppy', "Miller's roof", 3.6, ['Mill perch', 'Tower perch', 'Spire perch'], { arrows: [1, 0, 0] }),
      B('amber', 'Bram', "Cooper's roof", 0, ['Bell-frame perch', 'Chapel perch', 'Vine perch'], { arrows: [0, 1, 0] }),
      B('teal', 'Maren', "Smith's roof", -3.6, ['Forge perch', 'Awning perch', 'Orchard perch'], { arrows: [0, 0, 1] }),
    ],
  }),
  // ---- Act III: The bell-tower round (rest beat opens the act) ----
  buildRoute({
    id: 9, name: 'Twin Approaches', act: 'The bell-tower round', par: 6, stages: 2,
    splitApproach: true,
    systems: { hawk: { patrol: ['jaR0', 'approachB', 'jbR0'] } },
    hint: 'Two approach perches — sunrise and shady — but the hawk patrols chimney perch → shady approach → laundry perch. The shady queue waits on turns 2 and 5, or 2 seed calms the hawk and both letters come home together.',
    birds: [
      B('red', 'Poppy', "Baker's roof", 4.8, ['Chimney perch', 'Laundry perch']),
      B('teal', 'Maren', "Chandler's roof", 1.6, ['Gable perch', 'Awning perch']),
      B('amber', 'Bram', "Cooper's roof", -1.6, ['Orchard perch', 'Vine perch']),
      B('plum', 'Wren', "Weaver's roof", -4.8, ['Loom perch', 'Dye-yard perch']),
    ],
  }),
  buildRoute({
    id: 10, name: "Wren's Detour", act: 'The bell-tower round', par: 8, stages: 2,
    broken: ['3:0'],
    systems: {
      wind: { gusts: [{ from: 'jbR0', to: 'approach', sideways: 'crossbR0', turns: [3, 7] }] },
      hawk: { patrol: ['jaR0', 'approach', 'jbR0'] },
    },
    hint: "Wren's first wire is down, Poppy's glaze lane gusts on turns 3 and 7, and the hawk holds the approach on turns 2, 5 and 8. Every shared perch serves two birds — and two systems — in turn.",
    birds: [
      B('red', 'Poppy', "Potter's roof", 4.8, ['Kiln perch', 'Glaze perch']),
      B('teal', 'Maren', "Tailor's roof", 1.6, ['Button perch', 'Awning perch']),
      B('amber', 'Bram', "Miller's roof", -1.6, ['Mill perch', 'Vine perch']),
      B('plum', 'Wren', "Weaver's roof", -4.8, ['Loom perch', 'Dye-yard perch']),
    ],
  }),
  buildRoute({
    id: 11, name: 'The Whole Village', act: 'The bell-tower round', par: 9, stages: 3,
    systems: { hawk: { patrol: ['approach', 'jcP3', 'jbR0'] } },
    hint: 'Four birds, three rows each, and the hawk opens on the dovecote approach itself (turns 1, 4, 7, 10). The queue is the puzzle: who waits, who bounces, who pays seed to calm the sky.',
    birds: [
      B('red', 'Poppy', "Baker's roof", 4.8, ['Chimney perch', 'Laundry perch', 'Tower perch']),
      B('teal', 'Maren', "Chandler's roof", 1.6, ['Gable perch', 'Awning perch', 'Chapel perch']),
      B('amber', 'Bram', "Cooper's roof", -1.6, ['Orchard perch', 'Vine perch', 'Bell-frame perch']),
      B('plum', 'Wren', "Weaver's roof", -4.8, ['Loom perch', 'Dye-yard perch', 'Spire perch']),
    ],
  }),
  buildRoute({
    id: 12, name: 'Dawn Bell Round', act: 'The bell-tower round', par: 10, stages: 3,
    broken: ['0:2', '2:1', '1:0'],
    systems: {
      wind: { gusts: [{ from: 'jcP1', to: 'approach', sideways: 'crosscP1', turns: [3, 9] }] },
      hawk: { patrol: ['approach', 'jcT3', 'jbR0'] },
    },
    hint: 'The last round: three wires down, Wren\'s chapel lane gusting on turns 3 and 9, the hawk on the approach on turns 1, 4, 7 and 10. Cross where you must, queue where you can, spend seed where you must.',
    birds: [
      B('red', 'Poppy', "Miller's roof", 4.8, ['Mill perch', 'Tower perch', 'Spire perch']),
      B('plum', 'Wren', "Weaver's roof", 1.6, ['Loom perch', 'Dye-yard perch', 'Chapel perch']),
      B('amber', 'Bram', "Cooper's roof", -1.6, ['Orchard perch', 'Vine perch', 'Bell-frame perch']),
      B('teal', 'Maren', "Smith's roof", -4.8, ['Forge perch', 'Awning perch', 'Gable perch']),
    ],
  }),
];

const nodeMaps = new WeakMap();
export function nodeById(route, id) {
  let map = nodeMaps.get(route);
  if (!map) { map = new Map(route.nodes.map((n) => [n.id, n])); nodeMaps.set(route, map); }
  return map.get(id) || null;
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
  if (kind === 'calm' && !(route.systems && route.systems.hawk)) {
    return { ok: false, reason: 'No hawk patrols this route — save the seed.' };
  }
  if (kind === 'calm' && st.hawkCalmTurns > 0) {
    return { ok: false, reason: 'The hawk is already calmed for the next Loose.' };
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
    const exits = node.out.slice();
    const gusts = route.systems && route.systems.wind && route.systems.wind.gusts;
    if (gusts) for (const g of gusts) if (g.from === cur) exits.push(g.sideways);
    for (const nxt of exits) {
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
// arrow configuration — arrow state never constrains future turns,
// only the flip count. The exact search is A* over pigeon positions
// + delivered (arrow settings of occupied junctions enumerated,
// each transition applied through applyLoose itself), guided by an
// admissible heuristic: the longest graph distance any undelivered
// bird still has to fly. Plain BFS layers explode on 4-bird routes
// (M2: OOM); A* stays goal-directed and still certifies par.
// Homeward perches canonicalize in the visited key (home/home2 both
// fly to the same start roof next Loose, so they are one state).
// Returns [{type:'flip',node}|{type:'loose'}] turn-optimal,
// flip-lean among equal lines found, or null if unwinnable within
// maxTurns. With wind/hawk bound (M4), turn joins the visited
// key so timed revisits stay searchable; rescues are not searched
// (par is the no-rescue line — seed buys slack, not par).
export function solve(route, maxTurns = route.budget) {
  const js = junctions(route);
  const start = createState(route);
  const canon = (id) => {
    const n = nodeById(route, id);
    return n && n.kind === 'perch' && n.id.startsWith('home') ? `home:${n.out[0]}` : id;
  };
  const key = (st) => st.pigeons.map((p) => (p.delivered ? '✓' : canon(p.at))).join(',')
    + (route.systems ? `|${st.turns}` : '');
  const distCache = new Map();
  const dist = (id, colour) => {
    const k = `${id}|${colour}`;
    if (!distCache.has(k)) distCache.set(k, graphDistance(route, id, colour));
    return distCache.get(k);
  };
  const heuristic = (st) => Math.max(0, ...st.pigeons
    .filter((p) => !p.delivered).map((p) => dist(p.at, p.colour)));
  // Binary heap by (f, h, flips).
  const heap = [];
  const before = (x, y) => x.f !== y.f ? x.f < y.f
    : x.h !== y.h ? x.h < y.h : x.flips < y.flips;
  const push = (e) => {
    heap.push(e);
    for (let i = heap.length - 1; i > 0;) {
      const parent = (i - 1) >> 1;
      if (!before(heap[i], heap[parent])) break;
      [heap[i], heap[parent]] = [heap[parent], heap[i]]; i = parent;
    }
  };
  const pop = () => {
    const top = heap[0]; const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0;;) {
        const l = 2 * i + 1; const r = l + 1; let m = i;
        if (l < heap.length && before(heap[l], heap[m])) m = l;
        if (r < heap.length && before(heap[r], heap[m])) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]]; i = m;
      }
    }
    return top;
  };
  const h0 = heuristic(start);
  push({ st: start, g: 0, h: h0, f: h0, flips: 0, parent: null, actions: [] });
  const bestG = new Map([[key(start), 0]]);
  const reconstruct = (entry) => {
    const parts = [];
    for (let e = entry; e; e = e.parent) parts.push(e.actions);
    return parts.reverse().flat();
  };
  while (heap.length) {
    const entry = pop();
    const { st, g, flips } = entry;
    if (g > (bestG.get(key(st)) ?? Infinity)) continue;
    if (st.status === 'won') return reconstruct(entry);
    if (g >= maxTurns) continue;
    const occupied = js.filter((j) => st.pigeons.some((p) => !p.delivered && p.at === j.id));
    // Arrow options per occupied junction, deduped by canonical
    // destination (home/home2 are one choice; keep the cheaper).
    const options = occupied.map((j) => {
      const byDest = new Map();
      for (let a = 0; a < j.out.length; a++) {
        const cost = (a - st.arrows[j.id] + j.out.length) % j.out.length;
        const dest = canon(j.out[a]);
        if (!byDest.has(dest) || cost < byDest.get(dest).cost) byDest.set(dest, { a, cost });
      }
      return [...byDest.values()];
    });
    const combos = [];
    (function build(i, acc) {
      if (i === occupied.length) { combos.push(acc.slice()); return; }
      for (const opt of options[i]) { acc.push(opt); build(i + 1, acc); acc.pop(); }
    })(0, []);
    for (const combo of combos) {
      const next = cloneState(st);
      let addFlips = 0;
      const flipActions = [];
      occupied.forEach((j, i) => {
        addFlips += combo[i].cost;
        for (let f = 0; f < combo[i].cost; f++) flipActions.push({ type: 'flip', node: j.id });
        next.arrows[j.id] = combo[i].a;
      });
      next.flips += addFlips;
      const r = applyLoose(route, next);
      if (!r.ok || next.status === 'lost') continue;
      const ng = g + 1;
      const k = key(next);
      if (ng >= (bestG.get(k) ?? Infinity) && next.status !== 'won') continue;
      if (next.status !== 'won') bestG.set(k, ng);
      const h = heuristic(next);
      if (ng + h > maxTurns && next.status !== 'won') continue;
      push({
        st: next, g: ng, h, f: ng + h, flips: flips + addFlips,
        parent: entry, actions: [...flipActions, { type: 'loose' }],
      });
    }
  }
  return null;
}

export function solveTurns(route) {
  const line = solve(route);
  return line ? line.filter((a) => a.type === 'loose').length : null;
}

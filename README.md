# The Dovecote Post

A 3D dawn-village **pigeon-post routing puzzle** built with Three.js.
The village wakes under a peach sky and the pigeons are restless on the
rooftops. Swing each junction perch's brass arrow to the lane you want,
then loose the whole flock one hop at a time — every letter home to its
matching-colour cote before the dawn bell runs out.

![Menu](docs/screenshots/menu-1280x720.png)
![Gameplay](docs/screenshots/gameplay-1280x720.png)

## How to play

- **Flip a junction perch** — tap it (or keys 1–9/0, or arrows + Enter).
  Its arrow swings to the next lane; the perch button names where the
  arrow points now. Flipping is **free** — read every arrow first.
- **Loose!** (Space) advances *every* undelivered pigeon one hop along
  its current lane and costs **one turn**. The flock moves together,
  so timing is the puzzle.
- Each pigeon must reach the **cote matching its satchel colour**.
  Arrive at the wrong cote and she circles back to the perch she came
  from — turn spent, refusal named.
- **Wrong lanes are dear:** homeward wires send a bird all the way
  back to its start roof, and cross wires swap birds between rows.
  The shared approach perch serves whoever arrives, so deliveries are
  sequenced flip by flip between Looses.
- Deliver every letter within the turn budget; match par for rank S.
  `R` restages, `P` pauses, `M` mutes.
- **Wind** (from Route 5): a teal-ribboned lane gusts on its named
  turns and blows a bird flying it sideways onto the cross perch.
  The post card and perch buttons warn you the turn before.
- **The hawk** (from Route 7): patrols named perches, one a turn,
  and scares back any bird that lands on it. It always sits, red
  ring and all, where the next Loose would meet it.
- **Seed & tips:** spare turns on a win bank as seed in the tin
  (once per route per improvement — no farming). Spend 2 seed (`C`)
  to calm the hawk for one Loose, or 3 seed (`E`) for an extra turn.
  Yesterday's speed buys today's rescue; waiting out the hawk costs
  the very turns tips price.

Twelve routes ship in v1.0.0 — the full release — across three acts — *Dawn over the
village*, *Market bells* and *The bell-tower round* — with sawtooth
solver-certified pars (5, 6, 6, 7 / 6, 7, 7, 8 / 6, 8, 9, 10 turns,
budgets par + 3; a rest beat opens each act). Later routes add a
fourth bird (Wren, in plum), staggered starts, scrambled arrows,
broken onward wires that force cross-lane detours, and twin approach
perches. The depth systems bind one at a time, then combined: wind
on Routes 5–6, the hawk on 7, both on 8, the hawk over the shady
approach on 9, both on 10, the hawk opening on the approach itself
on 11, and everything at once on the Dawn Bell Round. Ablations
prove each system raises par on its teach route (wind 6 vs 5 calm,
hawk 7 vs 6, both 10 vs 9 bare on Route 12).

## Tech

- Three.js **0.160.0** via pinned jsdelivr import map, no build step —
  static files, GitHub Pages ready.
- `physics.js` is a pure deterministic sim (no DOM/canvas/random):
  stacks of lanes, flips, Loose, wrong-cote bounce, score/rank, the
  bound wind/hawk/seed systems, and an exact solver that certifies
  every par through the same `applyFlip`/`applyLoose` the game uses.
- `game.js` is the view: authored dovecote tower, rooftop village
  in a dawn valley (layered hill ridges, church spire, turning
  windmill, market stalls, bunting, lamps, flower beds and a cobble
  plaza with a compass medallion; procedural roof-shingle, plaster,
  stone, plank and grass textures; pigeons with iridescent neck
  bibs, wing bars, fanned tails and wax-sealed satchels),
  animated pigeons with coloured satchels, lane highlighting, feather
  bursts, chimney smoke, circling flock, Web Audio coos/flutters/bell
  and morning music. Custom parchment post-office UI — postmark-stamped menu letter,
  air-mail route cards, wax-seal Loose button. Feel pass (v0.3.0): junction arrows wind up, spring
  with overshoot and settle with a brass tick; the flock crouches,
  leaves perch by perch, banks and pitches along each arc with a
  flap–glide–flare wingbeat, and lands with a squash, feather puff
  and ring pulse; deliveries bounce the cote and kick its flag,
  wrong cotes get a red pulse and a head-shake, and the dawn bell
  tolls with a swinging bell and closing vignette over the last two
  turns. The camera frames each route from its bounds and pushes in
  while the flock is airborne; dawn light lifts as the round runs.
- Bot gates: random (0/500 seeded per route), greedy-advance, greedy
  shortest-flip, same-flip-repeat, loose-spam and no-input bots all
  fail every route; the solver wins at par.

## Develop

```sh
npm run serve        # python3 -m http.server 8971
npm test             # smoke + bot (pure sim)
npm run render-check # headless Chromium: menu, solver win, bounce, loss
npm run tail-check   # deep links + size sweep overflow
npm run screenshots  # docs/screenshots set
```

Deep links for playtests (not in player UI): `?level=N`, `?unlock=1`.

## License

MIT — see [LICENSE](LICENSE).

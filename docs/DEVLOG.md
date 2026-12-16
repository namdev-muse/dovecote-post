# Devlog — The Dovecote Post

## v1.0.0 — Release (2026-12-16)

The dawn round is complete. Twelve routes across three acts, flip-and-loose
routing with wind gusts, a hawk patrol and the seed-and-tips economy binding
together, a showpiece parchment post-office menu over the live village, and
solver-certified pars on every route. Release-only bump from the playtested
v0.5.0 build — no gameplay, feel or UI changes. PEAK scorecard 2.6 average,
no category below 2; final live playthrough FUN GO (see sprint log).

## v0.5.0 — M5 PEAK graphics + menu max-out (2026-12-16)

The village gets its valley. Layered hill ridges, a church spire
and a turning windmill sit behind the rooftops; the routes stand
on a cobble plaza with a compass medallion, market stalls under
striped awnings, dawn lamps, bunting, flower beds, barrels and
crates. Every surface is authored now: procedural roof shingles,
lime plaster, coursed stone, walnut planks and grass speckle;
half-timbered houses with dormers, flower boxes and door awnings;
the dovecote tower gains a railed balcony and a pigeon
weathervane. Pigeons are bigger, with iridescent neck bibs, twin
wing bars, fanned barred tails and wax-sealed satchels; cotes get
stone footings, pennant strings and tiled roofs; junction arrows
grow pennant tails; gust chevrons stream sideways so the blow
reads in motion. The menu is a posted letter — postmark stamp,
air-mail route cards, sheen-swept wax-seal button — over the live
village. Fixes: the seed-tin chip refreshes the moment tips bank,
and birds sharing a perch queue along the crossbar instead of
stacking.

## v0.4.0 — M4 depth systems bind (2026-12-16)

The sealed pages open, one at a time, then combined. **Wind**
(Routes 5–6): a teal-ribboned lane gusts on named turns and blows
a bird sideways onto the cross perch — the optimal line on the
teach route re-routes to dodge it. **The hawk** (Route 7): an
authored slate-brown raptor patrols named perches one turn at a
time, always perched where the next Loose would meet it, red ring
and amber eyes; landing on it scares a bird back by name, and the
optimal line waits it out. **Seed & tips** bank on every route:
spare turns become seed (once per route per improvement, so the
tin can't be farmed), spent on calming the hawk for a Loose (2)
or an extra turn (3). Routes 8/10/12 bind wind+hawk together —
waiting out one system costs the turns the other prices, and
yesterday's speed buys today's rescue. Pars re-certified by the
exact solver (5,6,6,7 / 6,7,7,8 / 6,8,9,10); ablations prove each
system changes optimal play (wind 6 vs 5, hawk 7 vs 6, both 10 vs
9). Post-card chips are live telegraphs now, perch buttons warn
"GUST next!" / "HAWK there!", and every denial still names itself.

## v0.3.0 — M3 feel & juice (2026-12-16)

The core verb gets its game feel. Flipping a perch now winds the
brass arrow up against the throw, springs it round with overshoot,
and lands it with a settle tick and ring pulse — the perch button
pops and names the lane kind (cross lanes and homeward wires say so
before you commit). Loose is a sequence, not a teleport: birds
crouch, leave perch by perch with staggered takeoffs, pitch and
bank along their arcs with a flap–glide–flare wingbeat, shed the
odd feather, and land with a squash, puff and pulse. Deliveries
bounce the cote, kick its flag and chime per bird; a wrong cote
answers with a red pulse, a named pop and a head-shake. The dawn
bell presses in over the last two turns — toll, swinging bell,
closing vignette — while dawn light lifts as the round runs. The
camera frames each route from its bounds (route 12 sits wider than
route 1) and pushes in while the flock is airborne. Audio is mixed
through a compressor with the music ducking under each Loose.

## v0.2.0 — M2 level craft: twelve routes (2026-12-16)

The round grows to twelve routes in three acts — Dawn over the
village, Market bells, The bell-tower round — with sawtooth pars
(5,6,6,7 / 5,6,6,7 / 5,7,8,9) and a rest beat opening each act.
Escalation is by composition, not bigger numbers: Wren joins in plum
as a fourth bird, staggered starts turn head starts into timing
problems, scrambled arrows punish loose-spam, broken onward wires
force cross-lane detours through shared perches, and twin approach
perches (route 9) deliver in parallel. Every par is certified by the
exact solver — rewritten as A* after plain BFS layers OOM'd on
4-bird routes — and random/greedy/same-flip/loose-spam/no-input bots
fail all twelve routes.

## v0.1.0 — M1 core (2026-12-15)

First light over the village. The Dovecote Post is a 3D pigeon-post
routing puzzle: flip junction perches for free, then Loose the whole
flock one hop per turn and deliver every letter to its matching cote
before the dawn bell.

- **Core verb:** flip a junction perch's brass arrow to the next lane
  (free), then Loose! — every undelivered pigeon hops one lane for one
  turn. Wrong cote = named refusal + circle back; homeward lanes fly
  a bird back to its start roof; cross lanes swap rows; the shared
  approach perch sequences deliveries flip by flip.
- **3 routes** (First Post, Market Morning, The Long Round), pars
  5 / 6 / 6 turns certified by an exact solver in `physics.js`
  searching through `applyFlip`/`applyLoose` themselves; budgets
  par + 3; best score + S/A/B rank saved per route.
- **Bot gates:** random 0/500 per route, greedy-advance, greedy
  shortest-flip, same-flip-repeat, loose-spam and no-input bots all
  fail every route. Free flips make blundering cheap to attempt, so
  routes punish it in turns: several arrows must be right on the same
  Loose, and wrong lanes cost the long flight home.
- **Seeded depth systems** (locked "?" chips, bind at M4): wind gusts
  blow birds sideways off marked lanes; a hawk patrol scares birds
  back; seed & tips bank fast rounds into calm-hawk / extra-turn
  rescues. Defined and unit-tested in the pure sim, including the
  wind-into-hawk interaction.
- **Identity:** dawn village — peach/rose sky, slate-blue rooftops,
  cream stone, teal shutters, terracotta pots, white pigeons with
  coloured letter satchels, authored dovecote tower. Parchment
  post-office UI, wax-seal Loose button, serif small-caps, live
  animated menu (circling flock, chimney smoke, drifting clouds).
- **Juice:** flight arcs with wing flaps, arrow swings, delivery
  feather bursts + bell, denial wiggle/toasts, Web Audio coos,
  flutters, bell and morning music.

M1 was built and verified locally (smoke/bot/render/tail/screenshots);
repo creation, upload and the live playtest belong to the first
milestone run of the sprint.

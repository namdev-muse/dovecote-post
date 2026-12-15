# Devlog — The Dovecote Post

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

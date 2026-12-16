// The Dovecote Post v1.0.0 — headless render check: menu renders
// over the live village, route 1 starts, flips are free, the
// solver line wins at par, wrong-cote bounce is named, loose-spam
// loses, locked chips answer, settings toggles apply, no console
// errors. Run: node tests/render-check.js
import path from 'node:path';
import os from 'node:os';
import { launchGame, makeChecker } from './browser-harness.js';

const SHOTS = path.join(os.tmpdir(), 'dovecote-post-render-check');
const { check, summary } = makeChecker('render-check');

async function waitIdle(page) {
  await page.waitForFunction(() => !window.__dovecote.info().busy, null, { timeout: 20000 });
}
async function flip(page, node) {
  await page.evaluate((n) => window.__dovecote.flip(n), node);
  await page.waitForTimeout(120);
}
async function loose(page) {
  await page.evaluate(() => window.__dovecote.loose());
  await waitIdle(page);
  await page.waitForTimeout(150);
}

const game = await launchGame({ width: 1280, height: 720 });
try {
  const { page } = game;
  await game.goto('');
  let inf = await page.evaluate(() => window.__dovecote.info());
  check('menu renders at v1.0.0', inf.version === '1.0.0' && inf.screen === 'menu');
  check('menu screenshot', await game.shot(path.join(SHOTS, 'menu.png')));

  await page.evaluate(() => window.__dovecote.startLevel(1));
  await page.waitForTimeout(800);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('route 1 starts playing', inf.screen === 'playing' && inf.levelId === 1 && inf.turns === 0);
  check('route 1 par 5 budget 8', inf.par === 5 && inf.budget === 8);
  check('gameplay screenshot', await game.shot(path.join(SHOTS, 'gameplay.png')));

  // Flips are free.
  await flip(page, 'jaR0');
  inf = await page.evaluate(() => window.__dovecote.info());
  check('flip spends no turn', inf.turns === 0 && inf.flips === 1);
  const dest = await page.evaluate(() =>
    document.querySelector('.perch-btn[data-node-id="jaR0"] .perch-dest').textContent);
  check('perch button names arrow destination', /➤/.test(dest), dest);
  await page.waitForFunction(() => window.__dovecote.info().feel.settles >= 1,
    null, { timeout: 10000 }); // anticipation -> spring swing -> settle tick
  inf = await page.evaluate(() => window.__dovecote.info());
  check('flip swing settles with tick', inf.feel.swings >= 1 && inf.feel.settles >= 1,
    JSON.stringify(inf.feel));
  const r1Dist = inf.cameraTargetDist;
  check('route 1 camera framed', r1Dist > 17 && r1Dist < 22, String(r1Dist));

  // Restart; solver line wins at par (loose, flip ja x2 each,
  // loose, flip jb x2 each, loose, loose, flip approach, loose).
  await page.evaluate(() => window.__dovecote.startLevel(1));
  await page.waitForTimeout(500);
  await loose(page);
  for (const id of ['jaR0', 'jaR0', 'jaT1', 'jaT1']) await flip(page, id);
  await loose(page);
  for (const id of ['jbR0', 'jbR0', 'jbT1', 'jbT1']) await flip(page, id);
  await loose(page);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('both birds at approach after turn 3',
    inf.pigeons.every((p) => p.at === 'approach'), JSON.stringify(inf.pigeons));
  const toastShown = await page.evaluate(() =>
    document.getElementById('toast').classList.contains('show'));
  check('no stale toast after a clean turn', toastShown === false);
  check('flights took off and landed', inf.feel.takeoffs >= 6 && inf.feel.landings >= 6,
    JSON.stringify(inf.feel));
  await loose(page); // red home, teal bounces (named)
  inf = await page.evaluate(() => window.__dovecote.info());
  const toast = await page.evaluate(() => document.getElementById('toast-text').textContent);
  check('wrong-cote bounce named in toast', /not Maren's cote/.test(toast), toast);
  check('one delivered after turn 4', inf.delivered === 1);
  check('delivery + wrong-cote flourishes fired',
    inf.feel.deliveries >= 1 && inf.feel.wrongCotes >= 1, JSON.stringify(inf.feel));
  await flip(page, 'approach');
  await loose(page);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('solver line wins at par 5', inf.status === 'won' && inf.turns === 5, JSON.stringify(inf));
  check('rank S at par', inf.rank === 'S', inf.rank);
  check('tips banked as seed on win (tin 3)', inf.seed === 3, String(inf.seed));
  await page.waitForTimeout(1000);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('complete screen shows', inf.screen === 'complete', inf.screen);
  check('complete screenshot', await game.shot(path.join(SHOTS, 'complete.png')));
  const seedChip = await page.evaluate(() => document.getElementById('chip-seed').textContent);
  check('seed tin chip refreshes after banking (M5 fix)', seedChip === `Seed tin: ${inf.seed}` && inf.seed > 0, seedChip);

  // Loose-spam loses; game-over screen shows.
  await page.evaluate(() => window.__dovecote.startLevel(2));
  await page.waitForTimeout(500);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('route 2 par 6 budget 9', inf.par === 6 && inf.budget === 9);
  for (let i = 0; i < 7; i++) await loose(page); // 2 turns left: bell pressure
  const pressure = await page.evaluate(() => ({
    plate: document.querySelector('.hud-plate').classList.contains('pressure'),
    tolls: window.__dovecote.info().feel.bellTolls,
  }));
  check('dawn-bell pressure at 2 turns left', pressure.plate && pressure.tolls >= 1,
    JSON.stringify(pressure));
  for (let i = 0; i < 2; i++) await loose(page);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('loose-spam loses route 2', inf.status === 'lost', inf.status);
  await page.waitForTimeout(1000);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('game-over screen shows', inf.screen === 'gameover', inf.screen);
  check('gameover screenshot', await game.shot(path.join(SHOTS, 'gameover.png')));

  // Depth chips answer by name (calm route: no hawk yet).
  await page.evaluate(() => window.__dovecote.startLevel(3));
  await page.waitForTimeout(500);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('route 3 starts, Poppy staggered out',
    inf.levelId === 3 && inf.pigeons[0].at === 'jaR0', JSON.stringify(inf.pigeons));
  await page.click('#chip-hawk');
  await page.waitForTimeout(200);
  const chipToast = await page.evaluate(() => document.getElementById('toast-text').textContent);
  check('hawk chip answers on calm route', /Hawk: none patrols this route/.test(chipToast), chipToast);

  // M4 wind: route 5 gust telegraph flips on before turn 2.
  await page.evaluate(() => window.__dovecote.startLevel(5));
  await page.waitForTimeout(600);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('route 5 wind bound, gust not next yet',
    inf.systems.includes('wind') && inf.gustNext === false, JSON.stringify(inf.systems));
  await loose(page);
  inf = await page.evaluate(() => window.__dovecote.info());
  const windChip = await page.evaluate(() => document.getElementById('chip-wind').textContent);
  check('gust telegraphed for next Loose', inf.gustNext === true && /Gust NEXT turn/.test(windChip), windChip);
  check('route5 wind screenshot', await game.shot(path.join(SHOTS, 'route5-wind.png')));

  // M4 hawk + seed: route 7 patrol telegraph, calm rescue spends
  // the banked tin, double-calm denied by name.
  await page.evaluate(() => window.__dovecote.startLevel(7));
  await page.waitForTimeout(600);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('route 7 hawk bound, next perch telegraphed',
    inf.systems.includes('hawk') && inf.hawkNext === 'jaR0' && inf.seed === 3,
    `${inf.hawkNext} seed ${inf.seed}`);
  check('route7 hawk screenshot', await game.shot(path.join(SHOTS, 'route7-hawk.png')));
  await page.evaluate(() => window.__dovecote.rescue('calm'));
  await page.waitForTimeout(200);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('calm rescue spends 2 seed, hawk hidden',
    inf.seed === 1 && inf.hawkCalmTurns === 1 && inf.hawkNext === null && inf.feel.rescues >= 1,
    `seed ${inf.seed} calm ${inf.hawkCalmTurns}`);
  await page.evaluate(() => window.__dovecote.rescue('calm'));
  await page.waitForTimeout(200);
  const calmToast = await page.evaluate(() => document.getElementById('toast-text').textContent);
  check('double calm denied by name', /already calmed/.test(calmToast), calmToast);
  await page.evaluate(() => window.__dovecote.rescue('turn'));
  await page.waitForTimeout(200);
  const turnToast = await page.evaluate(() => document.getElementById('toast-text').textContent);
  check('extra turn denied when tin short', /Not enough seed/.test(turnToast), turnToast);
  await page.evaluate(() => window.__dovecote.startLevel(3));
  await page.waitForTimeout(500);

  // Keyboard: arrows select, Enter flips, Space looses, P pauses.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('Enter flips selected junction free', inf.flips === 1 && inf.turns === 0);
  await page.keyboard.press(' ');
  await waitIdle(page);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('Space looses one turn', inf.turns === 1);
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('P pauses', inf.screen === 'paused');
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('P resumes', inf.screen === 'playing');
  await page.keyboard.press('r');
  await page.waitForTimeout(400);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('R restages', inf.turns === 0 && inf.flips === 0 && inf.screen === 'playing');

  // Route 12 (4 birds, 3 stages, two broken wires) starts; menu
  // carries 12 cards under 3 act heads.
  await page.evaluate(() => window.__dovecote.startLevel(12));
  await page.waitForTimeout(600);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('route 12 starts playing', inf.levelId === 12 && inf.screen === 'playing'
    && inf.pigeons.length === 4, JSON.stringify(inf.pigeons));
  check('route 12 camera sits wider than route 1', inf.cameraTargetDist > r1Dist,
    `${inf.cameraTargetDist} vs ${r1Dist}`);
  check('route 12 screenshot', await game.shot(path.join(SHOTS, 'route12.png')));
  await page.evaluate(() => window.__dovecote.startLevel(9));
  await page.waitForTimeout(500);
  inf = await page.evaluate(() => window.__dovecote.info());
  check('route 9 twin approaches start', inf.levelId === 9 && inf.screen === 'playing');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.click('#btn-quit-pause');
  await page.waitForTimeout(500);
  const menuCounts = await page.evaluate(() => ({
    cards: document.querySelectorAll('.route-card').length,
    acts: document.querySelectorAll('.act-head').length,
  }));
  check('menu shows 12 route cards, 3 act heads',
    menuCounts.cards === 12 && menuCounts.acts === 3, JSON.stringify(menuCounts));
  check('menu12 screenshot', await game.shot(path.join(SHOTS, 'menu12.png')));

  // Settings toggles apply (accessibility).
  await page.evaluate(() => {
    document.getElementById('set-shake').click();
    document.getElementById('set-flash').click();
    document.getElementById('set-music').click();
  });
  inf = await page.evaluate(() => window.__dovecote.info());
  check('settings toggles apply',
    inf.settings.shake === false && inf.settings.flash === false && inf.settings.music === false,
    JSON.stringify(inf.settings));

  check('zero console/page errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
process.exit(summary() > 0 ? 1 : 0);

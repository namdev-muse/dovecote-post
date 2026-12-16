// The Dovecote Post v0.5.0 — capture the README / scorecard set:
// menu + active play at desktop, ultrawide and portrait, a flight
// motion sequence, wrong-cote bounce, complete and game-over.
// Run: node tests/screenshots.js
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, makeChecker } from './browser-harness.js';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'screenshots');
const { check, summary } = makeChecker('screenshots');

async function waitIdle(page) {
  await page.waitForFunction(() => !window.__dovecote.info().busy, null, { timeout: 20000 });
}
async function flip(page, node) {
  await page.evaluate((n) => window.__dovecote.flip(n), node);
  await page.waitForTimeout(110);
}
async function loose(page) {
  await page.evaluate(() => window.__dovecote.loose());
  await waitIdle(page);
  await page.waitForTimeout(180);
}

{
  const game = await launchGame({ width: 1280, height: 720 });
  try {
    const { page } = game;
    await game.goto('');
    await page.waitForTimeout(800);
    check('menu-1280x720', await game.shot(path.join(OUT, 'menu-1280x720.png')));
    await page.evaluate(() => window.__dovecote.startLevel(1));
    await page.waitForTimeout(900);
    check('gameplay-1280x720', await game.shot(path.join(OUT, 'gameplay-1280x720.png')));
    // Motion 1: flip anticipation -> spring swing -> settle.
    await page.evaluate(() => window.__dovecote.flip('jaR0'));
    await page.waitForTimeout(70);
    check('motion-flip-a-anticipation', await game.shot(path.join(OUT, 'motion-flip-a-1280x720.png')));
    await page.waitForTimeout(190);
    check('motion-flip-b-swing', await game.shot(path.join(OUT, 'motion-flip-b-1280x720.png')));
    await page.waitForTimeout(520);
    check('motion-flip-c-settle', await game.shot(path.join(OUT, 'motion-flip-c-1280x720.png')));
    await page.evaluate(() => window.__dovecote.startLevel(1));
    await page.waitForTimeout(700);
    // Motion 2: loose (crouch) -> flight arc -> settle.
    await page.evaluate(() => window.__dovecote.loose());
    await page.waitForTimeout(120);
    check('motion-a-loose', await game.shot(path.join(OUT, 'motion-a-loose-1280x720.png')));
    await page.waitForTimeout(260);
    check('motion-b-flight', await game.shot(path.join(OUT, 'motion-b-flight-1280x720.png')));
    await waitIdle(page);
    await page.waitForTimeout(300);
    check('motion-c-settle', await game.shot(path.join(OUT, 'motion-c-settle-1280x720.png')));
    // Solver line to the approach, then the wrong-cote bounce.
    for (const id of ['jaR0', 'jaR0', 'jaT1', 'jaT1']) await flip(page, id);
    await loose(page);
    for (const id of ['jbR0', 'jbR0', 'jbT1', 'jbT1']) await flip(page, id);
    await loose(page);
    check('approach-1280x720', await game.shot(path.join(OUT, 'approach-1280x720.png')));
    await page.evaluate(() => window.__dovecote.loose());
    await page.waitForTimeout(430);
    check('bounce-1280x720', await game.shot(path.join(OUT, 'bounce-1280x720.png')));
    await waitIdle(page);
    await page.waitForTimeout(250);
    check('delivered-1280x720', await game.shot(path.join(OUT, 'delivered-1280x720.png')));
    await flip(page, 'approach');
    await loose(page);
    await page.waitForTimeout(2400);
    check('complete-1280x720', await game.shot(path.join(OUT, 'complete-1280x720.png')));
    // Route 2 + 3 active play, then game over by loose-spam.
    await page.evaluate(() => window.__dovecote.startLevel(2));
    await page.waitForTimeout(900);
    check('route2-1280x720', await game.shot(path.join(OUT, 'route2-1280x720.png')));
    await page.evaluate(() => window.__dovecote.startLevel(3));
    await page.waitForTimeout(900);
    check('route3-1280x720', await game.shot(path.join(OUT, 'route3-1280x720.png')));
    await page.evaluate(() => window.__dovecote.startLevel(5));
    await page.waitForTimeout(700);
    await loose(page); // gust telegraph live for turn 2
    check('route5-wind-1280x720', await game.shot(path.join(OUT, 'route5-wind-1280x720.png')));
    await page.evaluate(() => window.__dovecote.startLevel(7));
    await page.waitForTimeout(900);
    check('route7-hawk-1280x720', await game.shot(path.join(OUT, 'route7-hawk-1280x720.png')));
    await page.evaluate(() => window.__dovecote.startLevel(9));
    await page.waitForTimeout(900);
    check('route9-1280x720', await game.shot(path.join(OUT, 'route9-1280x720.png')));
    await page.evaluate(() => window.__dovecote.startLevel(12));
    await page.waitForTimeout(900);
    check('route12-1280x720', await game.shot(path.join(OUT, 'route12-1280x720.png')));
    for (let i = 0; i < 11; i++) await loose(page); // 2 turns left (budget 13)
    check('bell-pressure-1280x720', await game.shot(path.join(OUT, 'bell-pressure-1280x720.png')));
    for (let i = 0; i < 2; i++) await loose(page);
    await page.waitForTimeout(2400);
    check('gameover-1280x720', await game.shot(path.join(OUT, 'gameover-1280x720.png')));
    check('zero console/page errors', game.errors.length === 0, game.errors.join(' | '));
  } finally {
    await game.close();
  }
}
for (const [w, h, label] of [[2560, 1080, '2560x1080'], [1080, 2340, '1080x2340']]) {
  const game = await launchGame({ width: w, height: h });
  try {
    const { page } = game;
    await game.goto('');
    await page.waitForTimeout(800);
    check(`menu-${label}`, await game.shot(path.join(OUT, `menu-${label}.png`)));
    await page.evaluate(() => window.__dovecote.startLevel(2));
    await page.waitForTimeout(900);
    check(`gameplay-${label}`, await game.shot(path.join(OUT, `gameplay-${label}.png`)));
    check(`${label} zero console/page errors`, game.errors.length === 0, game.errors.join(' | '));
  } finally {
    await game.close();
  }
}
process.exit(summary() > 0 ? 1 : 0);

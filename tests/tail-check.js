// The Dovecote Post v0.5.0 — tail check: deep links, portrait fit
// and HUD/post-card/perch-bar overflow at the size-sweep
// viewports. Run: node tests/tail-check.js
import path from 'node:path';
import os from 'node:os';
import { launchGame, makeChecker } from './browser-harness.js';

const SHOTS = path.join(os.tmpdir(), 'dovecote-post-tail-check');
const { check, summary } = makeChecker('tail-check');

async function overflowReport(page) {
  return page.evaluate(() => {
    const bad = [];
    const vw = window.innerWidth; const vh = window.innerHeight;
    document.querySelectorAll(
      '#hud .hud-plate > *, #postcard, #perchbar, #controls-line, .panel').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      if (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2) {
        bad.push(`${el.id || el.className} [${Math.round(r.left)},${Math.round(r.top)}..${Math.round(r.right)},${Math.round(r.bottom)}] vs ${vw}x${vh}`);
      }
    });
    return bad;
  });
}

for (const [w, h, label] of [[1280, 720, '1280x720'], [2560, 1080, '2560x1080'], [1080, 2340, '1080x2340']]) {
  const game = await launchGame({ width: w, height: h });
  try {
    await game.goto('?level=2&unlock=1');
    const inf = await game.page.evaluate(() => window.__dovecote.info());
    check(`${label}: deep link ?level=2 starts route 2`,
      inf.levelId === 2 && inf.screen === 'playing');
    check(`${label}: unlock param opens all routes`, inf.unlocked === 12);
    await game.page.evaluate(() => window.__dovecote.flipIndex(0));
    await game.page.waitForTimeout(250);
    const after = await game.page.evaluate(() => window.__dovecote.info());
    check(`${label}: flip lands free`, after.flips === 1 && after.turns === 0);
    const bad = await overflowReport(game.page);
    check(`${label}: no HUD/post-card/perch-bar overflow`, bad.length === 0, bad.join('; '));
    await game.shot(path.join(SHOTS, `gameplay-${label}.png`));
    check(`${label}: zero console/page errors`, game.errors.length === 0, game.errors.join(' | '));
  } finally {
    await game.close();
  }
}

for (const [w, h, label] of [[1280, 720, '1280x720'], [1080, 2340, '1080x2340']]) {
  const game = await launchGame({ width: w, height: h });
  try {
    await game.goto('');
    await game.page.waitForTimeout(600);
    const bad = await overflowReport(game.page);
    check(`${label}: menu panel fits`, bad.length === 0, bad.join('; '));
    await game.shot(path.join(SHOTS, `menu-${label}.png`));
    check(`${label}: menu zero console/page errors`, game.errors.length === 0, game.errors.join(' | '));
  } finally {
    await game.close();
  }
}
process.exit(summary() > 0 ? 1 : 0);

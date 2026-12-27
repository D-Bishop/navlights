/* Shared helpers: opens the game straight from disk in headless Chromium, with real WebGL. */
const path = require('path');
const { chromium } = require('playwright');

const INDEX = 'file://' + path.resolve(__dirname, '..', 'index.html');
// Software WebGL, so the sea shader really runs on machines with no graphics card.
const ARGS = ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

// Runs in the page before the game loads.
function setup({ seed, freeze, settings, welcome }) {
  // Same "random" numbers on every run.
  let a = seed | 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Stop the draw loop; the test moves the clock itself with scene.update(dt).
  if (freeze) window.requestAnimationFrame = () => 0;
  // Skip the first-visit welcome unless a test asks for it.
  if (!welcome) localStorage.setItem('nightwatch.welcomed', '1');
  if (settings) localStorage.setItem('nightwatch.v1', JSON.stringify({ settings }));
}

async function open(browser, opts = {}) {
  const { width = 1280, height = 800, seed = 1, freeze = true, settings = null, welcome = false } = opts;
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  // Never send test traffic to the live visitor counts.
  await page.route(/gc\.zgo\.at|goatcounter\.com/, (r) => r.abort());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(setup, { seed, freeze, settings, welcome });
  await page.goto(INDEX);
  await page.waitForFunction(() => window.__nightwatch);
  return { page, errors, close: () => ctx.close() };
}

module.exports = { launch: () => chromium.launch({ args: ARGS }), open };

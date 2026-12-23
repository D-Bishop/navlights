/*
 * Rendering contact sheet: the same vessel, distance and moment under every mix of
 * fog, moonlight and sea, so a rendering change can be compared before and after.
 *
 *   node shots.js [--nm 1.5] [--type "Power-driven vessel underway (under 50 m)"] [--beta 50] [--zoom 0.5] [--out shots]
 *
 * Open shots/index.html to see the grid.
 */
const fs = require('fs');
const path = require('path');
const { launch, open } = require('./lib');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const nm = +arg('nm', 1.5), beta = +arg('beta', 50), zoom = +arg('zoom', 0.5);
const type = arg('type', 'Power-driven vessel underway (under 50 m)');
const out = path.resolve(__dirname, arg('out', 'shots'));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  const { page, close } = await open(browser, { width: 640, height: 400 });
  await page.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; }' });
  const rows = [];
  for (const fog of ['clear', 'haze', 'fog', 'thick']) for (const moon of [0, 15, 60]) {
    const cells = [];
    for (const sea of [5, 50, 100]) {
      const lights = await page.evaluate(({ fog, moon, sea, nm, beta, zoom, type }) => {
        const { scene, app } = window.__nightwatch;
        const cfg = window.NW.Vessels.CONFIGS.find((c) => c.title === type);
        if (!cfg) throw new Error('No vessel called: ' + type);
        scene.fogK = 1 / { clear: Infinity, haze: 9000, fog: 2500, thick: 900 }[fog];
        scene.moon = moon / 100;
        scene.waves.scale = sea <= 50 ? 0.1 + 0.9 * (sea / 50) : 1 + (sea - 50) / 50;
        scene.zoom = zoom;
        scene.targetFracY = 0.45;
        scene.vessel = scene.old = null;
        scene.time = 0;
        scene.show({ cfg, beta, dist: nm * 1852 });
        for (let i = 0; i < 160; i++) scene.update(0.05);
        scene.render();
        return scene.collectLights().map((l) => l.c + l.I.toFixed(2)).join(' ');
      }, { fog, moon, sea, nm, beta, zoom, type });
      const file = `${fog}-moon${moon}-sea${sea}.png`;
      await page.screenshot({ path: path.join(out, file) });
      cells.push(`<td><img src="${file}" width="400"><br>sea ${sea} · lights ${lights || 'none'}</td>`);
    }
    rows.push(`<tr><th>${fog}<br>moon ${moon}%</th>${cells.join('')}</tr>`);
  }
  await close();
  await browser.close();
  fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Night Watch shots</title>
<style>body{background:#111;color:#bbb;font:13px sans-serif}td,th{padding:6px;text-align:left}</style>
<h1>${type}, ${nm} nm, seen from ${beta}°, zoom ${zoom}</h1>
<p>The number after each light (W, R, G…) is its brightness from 0 to 1. Lights under 0.003 are not drawn.</p>
<table>${rows.join('\n')}</table>`);
  console.log('Wrote ' + path.join(out, 'index.html'));
})();

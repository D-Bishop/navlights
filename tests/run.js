/* Night Watch checks. Run: cd tests && npm install && npx playwright install chromium && npm test */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { launch, open } = require('./lib');

const tests = [];
const test = (name, opts, fn) => tests.push({ name, opts, fn });

// Plays one whole round in the page. `right(vessel, question)` decides each answer.
const playRound = (page, mode) => page.evaluate((mode) => {
  const a = window.__nightwatch.app;
  let expected = 0, asked = 0, correct = 0;
  const base = { id: 100, heading: 50, extra: 50 }, air = a.settings.fog === 'haze' ? 1.25 : 1;
  for (let guard = 0; a.$.recap.hidden && guard < 100; guard++) {
    const q = a.round.questions[a.qi];
    const ok = mode === 'perfect' || (mode === 'mostly wrong' && a.vesselCount > 8);
    const nm = a.scene.rangeNm();
    asked++;
    if (ok) { correct++; expected += Math.round((base[q.kind] * (1 + Math.min(nm, 6)) * air) / 5) * 5; }
    a.answer(ok ? q.correct : (q.correct + 1) % q.options.length);
    a.next();
  }
  return { expected, asked, correct, points: a.game.points, vessels: a.vesselCount };
}, mode);

test('starts cleanly, with WebGL and the new-visitor defaults', {}, async (page) => {
  const s = await page.evaluate(() => {
    const { app, scene } = window.__nightwatch;
    return { webgl: !!scene.sea, zoom: scene.zoom, ...app.settings };
  });
  assert.strictEqual(s.webgl, true, 'WebGL sea did not start');
  assert.deepStrictEqual([s.rules, s.mode, s.level, s.moon, s.sea, s.range, s.fog, s.zoom], ['intl', 'easy', 1, 50, 25, 'near', 'clear', 0.5]);
});

test('link preview: the picture is in the repo at the size the page claims', {}, async (page) => {
  const meta = await page.$$eval('meta[property^="og:"]', (ms) => Object.fromEntries(ms.map((m) => [m.getAttribute('property'), m.content])));
  assert.ok(meta['og:title'] && meta['og:description']);
  assert.ok(meta['og:image'].startsWith(meta['og:url']), 'the picture needs a full address on the live site');
  const png = fs.readFileSync(path.join(__dirname, '..', meta['og:image'].slice(meta['og:url'].length)));
  assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [+meta['og:image:width'], +meta['og:image:height']]);
});

test('perfect round: score, recap, saved history, play again', {}, async (page) => {
  const r = await playRound(page, 'perfect');
  assert.strictEqual(r.vessels, 10);
  assert.strictEqual(r.points, r.expected, 'points do not match base x (1 + nm, capped at 6)');
  assert.strictEqual(await page.textContent('#recapBig'), `${r.asked}/${r.asked}`);
  assert.ok(await page.isVisible('#recapBeer'), 'beer line should show at 70% or better');
  assert.ok(!(await page.isVisible('#recapMissWrap')), 'nothing was missed');
  assert.ok(!(await page.isVisible('#recapBars')), 'chart should be hidden after the first round');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nightwatch.v1')).stats.history);
  assert.strictEqual(saved.length, 1);
  await page.click('#offerNo');
  assert.ok(!(await page.isVisible('#recap')));
  assert.strictEqual(await page.textContent('#qCount'), 'Vessel 1 of 10');
  await playRound(page, 'perfect');
  assert.ok(await page.isVisible('#recapBars'), 'chart should show from the second round');
});

test('poor round: accuracy, missed vessels link to the rules, no beer line', {}, async (page) => {
  const r = await playRound(page, 'mostly wrong');
  assert.strictEqual(await page.textContent('#recapPct'), `${Math.round((100 * r.correct) / r.asked)}% correct`);
  assert.ok(!(await page.isVisible('#recapBeer')));
  const links = await page.$$eval('#recapMiss a', (as) => as.map((a) => a.href));
  assert.ok(links.length > 0);
  for (const l of links) assert.match(l, /^https:\/\/navcen\.uscg\.gov\/navigation-rules-amalgamated#/);
});

const offer = (page) => page.evaluate(() => (document.getElementById('recapOffer').hidden ? null
  : ['offerTitle', 'offerWhat', 'offerYes', 'offerNo'].map((id) => document.getElementById(id).textContent)));

test('a strong round offers the next level: Easy, Medium, Hard, then nothing', {}, async (page) => {
  await playRound(page, 'perfect');
  assert.strictEqual((await offer(page))[0], 'Ready for Medium?');
  assert.ok(!(await page.isVisible('#recapAgain')), 'the offer replaces Play another round');
  await page.keyboard.press('Enter');
  assert.ok(await page.isVisible('#recap'), 'a stray Enter must not choose');
  await page.click('#offerYes');
  assert.deepStrictEqual(await tuned(page), { level: 2, traffic: 'real', fog: 'clear', range: 'mixed', moon: 15, sea: 50, mode: 'medium' });
  assert.strictEqual(await page.textContent('#qCount'), 'Vessel 1 of 10');
  await playRound(page, 'perfect');
  assert.strictEqual((await offer(page))[0], 'Ready for Hard?');
  await page.click('#offerYes');
  const r = await playRound(page, 'perfect');
  assert.strictEqual(r.points, r.expected, 'haze should pay x 1.25');
  assert.strictEqual(await offer(page), null);
  await page.keyboard.press('Enter');
  assert.ok(!(await page.isVisible('#recap')), 'Enter still plays again when there is no offer');
});

test('a poor round, or one that switched settings partway, gets no offer', {}, async (page) => {
  await playRound(page, 'mostly wrong');
  assert.strictEqual(await offer(page), null);
  await page.click('#recapAgain');
  await page.evaluate(() => { const a = window.__nightwatch.app; a.answer(a.round.questions[0].correct); a.changeSetting('mode', 'medium'); });
  await playRound(page, 'perfect');
  assert.strictEqual(await offer(page), null);
});

test('after a no, three rounds pass before it asks again', {}, async (page) => {
  await playRound(page, 'perfect');
  await page.keyboard.press('Escape');
  assert.strictEqual((await tuned(page)).mode, 'easy');
  const asked = [];
  for (let i = 0; i < 4; i++) {
    await playRound(page, 'perfect');
    asked.push(!!(await offer(page)));
    if (i < 3) await page.click('#recapAgain');
  }
  assert.deepStrictEqual(asked, [false, false, false, true]);
});

test('My mix steps up one setting at a time: vessels, distance, haze', { settings: { mode: 'mine', level: 1, traffic: 'even', fog: 'clear', range: 'near', moon: 33, sea: 44 } }, async (page) => {
  const steps = [];
  for (let i = 0; i < 6; i++) {
    await playRound(page, 'perfect');
    const o = await offer(page);
    if (!o) break;
    steps.push(o[1]);
    await page.click('#offerYes');
  }
  const same = '. Nothing else changes.';
  assert.deepStrictEqual(steps, ['Vessels: Basics → + Working', 'Vessels: + Working → Everything', 'Distance: Near → Mixed', 'Distance: Mixed → Far', 'Fog: Clear → Haze'].map((x) => x + same));
  const end = { level: 3, traffic: 'even', fog: 'haze', range: 'horizon', moon: 33, sea: 44 };
  assert.deepStrictEqual(await tuned(page), { ...end, mode: 'mine' });
  assert.deepStrictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('nightwatch.v1')).settings.mine), end);
});

test('haze pays more than clear air at every distance', {}, async (page) => {
  const bad = await page.evaluate(() => {
    const a = window.__nightwatch.app, bad = [];
    for (const level of [1, 2, 3]) for (const range of ['near', 'mixed', 'horizon']) {
      const mean = {};
      a.quiz.setPool(level, 'inland');
      for (const fog of ['clear', 'haze']) {
        Object.assign(a.settings, { fog, range });
        let sum = 0;
        for (let i = 0; i < 2000; i++) {
          const q = a.quiz.newRound();
          a.placeRound(q);
          a.round = q; a.qi = 0; a.nm = q.dist / 1852;
          a.updateMeta();
          sum += +/worth (\d+)/.exec(a.$.qRange.textContent)[1] / (q.questions[0].kind === 'id' ? 1 : 0.5);
        }
        mean[fog] = sum / 2000;
      }
      if (mean.haze <= mean.clear) bad.push(`${range} deck ${level}: ${Math.round(mean.haze)} in haze, ${Math.round(mean.clear)} in clear air`);
    }
    return bad;
  });
  assert.deepStrictEqual(bad, []);
});

for (const [width, height] of [[1280, 560], [390, 664], [375, 553], [844, 340]]) {
  test(`the offer's buttons are in view at ${width} x ${height}`, { width, height }, async (page) => {
    await playRound(page, 'perfect');
    await page.evaluate(() => { // the longest recap: four vessels missed
      const a = window.__nightwatch.app;
      a.game.missed = new Map([1, 2, 3, 4].map((i) => [`Restricted in ability to maneuver, not making way ${i}`, { n: 1, rule: 'Rule 27(b)' }]));
      a.showRecap();
    });
    for (const id of ['#offerYes', '#offerNo']) {
      const b = await page.locator(id).boundingBox();
      assert.ok(b.y >= 0 && b.y + b.height <= height, `${id} at ${Math.round(b.y)} to ${Math.round(b.y + b.height)}`);
    }
  });
}

test('questions are well formed (2,000 vessels, every deck)', {}, async (page) => {
  const bad = await page.evaluate(() => {
    const { quiz } = window.__nightwatch.app, bad = [];
    for (const rules of ['inland', 'intl']) for (const level of [1, 2, 3]) {
      quiz.setPool(level, rules);
      for (let i = 0; i < 334; i++) for (const q of quiz.newRound().questions) {
        if (!(q.correct >= 0 && q.correct < q.options.length)) bad.push('no correct answer: ' + q.prompt);
        if (new Set(q.options).size !== q.options.length) bad.push('repeated answer: ' + q.options.join(' | '));
      }
    }
    return bad;
  });
  assert.deepStrictEqual(bad, []);
});

test('question card does not say how many questions a vessel has', {}, async (page) => {
  const r = await page.evaluate(() => {
    const a = window.__nightwatch.app, out = {};
    for (let i = 0; i < 200 && Object.keys(out).length < 2; i++) {
      a.vesselCount = 0;
      a.nextRound();
      out[a.round.questions.length > 1 ? 'several' : 'one'] = document.querySelector('.meta').textContent.replace(/\s+/g, ' ').trim();
    }
    return out;
  });
  for (const k of ['one', 'several']) assert.match(r[k], /^Vessel 1 of 10 [\d.]+ nm · worth \d+ points$/, k);
});

test('distance and points hold still while a vessel moves, and the score matches the card', {}, async (page) => {
  const r = await page.evaluate(() => {
    const { app: a, scene } = window.__nightwatch, meta = () => document.getElementById('qRange').textContent;
    let moved = 0;
    const bad = [];
    for (let i = 0; i < 40; i++) {
      a.vesselCount = 0;
      a.nextRound();
      const shown = meta(), start = scene.rangeNm(), before = a.stats.points;
      for (let s = 0; s < 60; s++) { scene.update(1); a.tick(1); }
      if (scene.rangeNm().toFixed(2) !== start.toFixed(2)) moved++;
      if (meta() !== shown) bad.push(`${shown} became ${meta()}`);
      a.answer(a.round.questions[0].correct);
      const worth = +/worth (\d+)/.exec(shown)[1];
      if (a.stats.points - before !== worth) bad.push(`${shown} scored ${a.stats.points - before}`);
    }
    return { moved, bad };
  });
  assert.ok(r.moved > 10, 'the vessels should really be moving');
  assert.deepStrictEqual(r.bad, []);
});

test('distance modes respect Near, Far and the fog', {}, async (page) => {
  const r = await page.evaluate(() => {
    const a = window.__nightwatch.app, out = {};
    for (const fog of ['clear', 'haze', 'fog']) for (const range of ['near', 'mixed', 'horizon']) {
      Object.assign(a.settings, { fog, range });
      const d = [];
      let hull = 0;
      for (let i = 0; i < 300; i++) { const q = a.quiz.newRound(); a.placeRound(q); d.push(q.dist); hull += q.horizon ? 1 : 0; }
      out[`${range}/${fog}`] = { min: Math.min(...d), max: Math.max(...d), hull };
    }
    return { ...out, vis: window.NW.FOG_VIS };
  });
  assert.strictEqual(r['horizon/clear'].hull, 300, 'Far in clear air should always be past the horizon');
  for (const fog of ['clear', 'haze', 'fog']) assert.ok(r[`near/${fog}`].max <= 2200, `Near went past 2,200 m in ${fog}`);
  for (const m of ['near', 'mixed', 'horizon']) {
    assert.ok(r[`${m}/fog`].max <= r.vis.fog * 0.85 + 1, `${m} in fog is beyond visibility`);
  }
});

test('the range beside Distance matches real rounds, on every deck', {}, async (page) => {
  const bad = await page.evaluate(() => {
    const a = window.__nightwatch.app, bad = [];
    for (const level of [1, 2, 3]) for (const [fog, modes] of Object.entries(window.NW.EXPECT_NM)) for (const [range, nm] of Object.entries(modes)) {
      a.quiz.setPool(level, 'inland');
      Object.assign(a.settings, { fog, range });
      const d = [];
      for (let i = 0; i < 1500; i++) { const q = a.quiz.newRound(); a.placeRound(q); d.push(q.dist / 1852); }
      const lo = nm[0], hi = nm[nm.length - 1], slack = nm.length > 1 ? 0.5 : 0.3; // the panel rounds
      const inside = d.filter((x) => x >= lo - slack && x <= hi + slack).length / d.length;
      const below = d.filter((x) => x < (lo + hi) / 2).length / d.length;
      if (inside < 0.75) bad.push(`${range}/${fog} deck ${level}: only ${Math.round(inside * 100)}% within ${nm.join(' to ')} nm`);
      // A range far too wide would pass that, so both halves must really get used.
      if (nm.length > 1 && (below < 0.05 || below > 0.95)) bad.push(`${range}/${fog} deck ${level}: ${nm.join(' to ')} nm is too wide`);
    }
    return bad;
  });
  assert.deepStrictEqual(bad, []);
});

test('Fog sets the distance, and your choice comes back when it lifts', { settings: { range: 'horizon' } }, async (page) => {
  await page.click('#modeBtn');
  const look = () => page.evaluate(() => ({
    buttons: document.querySelector('[data-setting="range"]').offsetHeight > 0,
    note: document.getElementById('rangeByFog').offsetHeight > 0,
    hint: document.getElementById('rangeHint').textContent,
    on: document.querySelector('[data-setting="range"] .on').textContent,
  }));
  assert.deepStrictEqual(await look(), { buttons: true, note: false, hint: '4 to 11 nm', on: 'Far' });
  await page.click('[data-setting="fog"] [data-v="fog"]');
  assert.deepStrictEqual(await look(), { buttons: false, note: true, hint: 'about 0.7 nm', on: 'Far' });
  await page.click('[data-setting="fog"] [data-v="haze"]');
  assert.deepStrictEqual(await look(), { buttons: true, note: false, hint: '3 to 6 nm', on: 'Far' });
});

const tuned = (page) => page.evaluate(() => {
  const { level, traffic, fog, range, moon, sea, mode } = window.__nightwatch.app.settings;
  return { level, traffic, fog, range, moon, sea, mode };
});
const press = (page, setting, v) => page.click(`[data-setting="${setting}"] [data-v="${v}"]`);

test('a returning player on Inland rules stays on Inland', { settings: { rules: 'inland', mode: 'easy' } }, async (page) => {
  assert.strictEqual(await page.evaluate(() => window.__nightwatch.app.settings.rules), 'inland');
  assert.match(await page.textContent('#modeLabel .long'), /Inland · Easy/);
});

test('settings saved before v2.9 are kept as My mix, with the drawer open', { settings: { rules: 'intl', level: 3, moon: 30, sea: 60, range: 'horizon', fog: 'haze', traffic: 'even' } }, async (page) => {
  assert.deepStrictEqual(await tuned(page), { level: 3, traffic: 'even', fog: 'haze', range: 'horizon', moon: 30, sea: 60, mode: 'mine' });
  await page.click('#modeBtn');
  assert.ok(await page.isVisible('#moonRange'), 'the drawer should be open');
  assert.match(await page.textContent('#modeLabel .long'), /International · My mix/);
});

test('difficulty: Hard sets everything, one change becomes My mix, and trying Easy does not lose it', {}, async (page) => {
  await page.click('#modeBtn');
  assert.ok(!(await page.isVisible('#moonRange')), 'the drawer should start closed');
  await press(page, 'mode', 'hard');
  const hard = { level: 3, traffic: 'even', fog: 'haze', range: 'horizon', moon: 0, sea: 75 };
  assert.deepStrictEqual(await tuned(page), { ...hard, mode: 'hard' });
  const world = await page.evaluate(() => {
    const { app, scene } = window.__nightwatch;
    return { moon: scene.moon, waves: scene.waves.scale, vis: Math.round(1 / scene.fogK), rare: app.quiz.pool.some((c) => c.id === 'mine'), traffic: app.quiz.traffic };
  });
  assert.deepStrictEqual(world, { moon: 0, waves: 1.5, vis: 9000, rare: true, traffic: 'even' });
  await page.click('#drawerBtn');
  await press(page, 'fog', 'clear');
  assert.deepStrictEqual(await tuned(page), { ...hard, fog: 'clear', mode: 'mine' });
  await press(page, 'mode', 'easy');
  assert.strictEqual((await tuned(page)).range, 'near');
  await press(page, 'mode', 'mine');
  assert.deepStrictEqual(await tuned(page), { ...hard, fog: 'clear', mode: 'mine' });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nightwatch.v1')).settings);
  assert.deepStrictEqual([saved.mode, saved.mine.fog, saved.drawer], ['mine', 'clear', true]);
});

test('moving a slider makes it My mix', {}, async (page) => {
  await page.click('#modeBtn');
  await page.click('#drawerBtn');
  await page.focus('#moonRange');
  await page.keyboard.press('ArrowRight');
  assert.deepStrictEqual(await tuned(page), { level: 1, traffic: 'real', fog: 'clear', range: 'near', moon: 51, sea: 25, mode: 'mine' });
});

test('changing settings does not use up the round, or run past vessel 10', {}, async (page) => {
  const r = await page.evaluate(() => {
    const a = window.__nightwatch.app, out = {};
    const finish = () => { while (true) { a.answer(0); if (a.qi === a.round.questions.length - 1) return; a.next(); } };
    for (const m of ['medium', 'hard', 'easy']) a.changeSetting('mode', m);
    out.unfinished = a.vesselCount;
    finish();
    a.changeSetting('mode', 'hard'); // she was finished, so this moves on
    out.finished = a.vesselCount;
    while (a.vesselCount < 10) { finish(); a.next(); }
    finish();
    a.changeSetting('mode', 'easy');
    out.last = a.vesselCount;
    a.next();
    out.recap = !a.$.recap.hidden;
    return out;
  });
  assert.deepStrictEqual(r, { unfinished: 1, finished: 2, last: 10, recap: true });
});

test('a small window can scroll to the end of the open settings', { width: 1000, height: 560, settings: { fog: 'haze' } }, async (page) => {
  await page.click('#modeBtn');
  const r = await page.evaluate(() => {
    const p = document.getElementById('settings');
    p.scrollTop = 1e4;
    return { panel: p.getBoundingClientRect().bottom, last: p.lastElementChild.getBoundingClientRect().bottom };
  });
  assert.ok(r.panel <= 560 && r.last <= 560, JSON.stringify(r));
});

test('a saved Thick fog, which no longer exists, becomes Fog', { settings: { fog: 'thick' } }, async (page) => {
  const s = await page.evaluate(() => {
    const { app, scene } = window.__nightwatch;
    return { fog: app.settings.fog, vis: 1 / scene.fogK, dist: app.round.dist, on: document.querySelector('[data-setting="fog"] .on').textContent };
  });
  assert.deepStrictEqual([s.fog, s.on], ['fog', 'Fog']);
  assert.ok(Math.abs(s.vis - 1500) < 1 && s.dist > 0 && s.dist <= 1500, `visibility ${s.vis}, distance ${s.dist}`);
});

test('every light on show is bright enough to read, in every fog and distance setting', {}, async (page) => {
  const r = await page.evaluate(() => {
    const a = window.__nightwatch.app, V = window.NW.Vessels, faint = [];
    const vis = window.NW.FOG_VIS;
    a.quiz.setPool(3, 'inland');
    for (const fog of Object.keys(vis)) for (const range of ['near', 'mixed', 'horizon']) {
      Object.assign(a.settings, { fog, range });
      for (let i = 0; i < 300; i++) {
        const q = a.quiz.newRound();
        a.placeRound(q);
        for (const b of q.cfg.bodies) for (const l of b.lights) {
          if (!V.arcHard(l, q.beta)) continue;
          const I = V.brightness(q.dist, l, V.bodyLength(b), 1 / vis[fog]);
          if (I < V.READABLE - 0.001) faint.push(`${range}/${fog} ${q.cfg.id} ${V.lightName(l)} ${I.toFixed(2)}`);
        }
      }
    }
    return faint;
  });
  assert.deepStrictEqual(r, []);
});

test('a towed barge\'s sidelights are dimmer than her tug\'s, in every fog, near and far', {}, async (page) => {
  const wrong = await page.evaluate(() => {
    const V = window.NW.Vessels, out = [];
    for (const id of ['tow-short', 'tow-long']) {
      const [tug, barge] = V.CONFIGS.find((c) => c.id === id).bodies;
      for (const [fog, vis] of Object.entries(window.NW.FOG_VIS)) for (const d of [400, 1500, 5000, 8500, 13300]) {
        const I = (b, k) => V.brightness(d - b.z, b.lights.find((l) => l.k === k), V.bodyLength(b), 1 / vis);
        for (const k of ['stbd', 'port']) if (I(barge, k) > 0.8 * I(tug, k)) out.push(`${id} ${fog} ${d} m ${k}`);
      }
    }
    return out;
  });
  assert.deepStrictEqual(wrong, []);
});
test('a new vessel starts out of sight and comes into view within a second or two', { settings: { sea: 5 } }, async (page) => {
  const r = await page.evaluate(() => {
    const { scene, app: a } = window.__nightwatch, bad = [], times = [];
    const inView = () => scene.vessel.bodies.some((b) => b.def.lights.some((l) => {
      const p = scene.project(scene.toWorld(b, l.p));
      return p && p[0] > 0 && p[0] < scene.W;
    }));
    a.quiz.setPool(3, 'inland');
    for (let i = 0; i < 150; i++) {
      for (let k = 0; k < 240; k++) scene.update(1 / 60);
      a.settings.range = ['near', 'mixed', 'horizon'][i % 3];
      a.vesselCount = 0;
      a.nextRound();
      scene.update(1 / 60);
      const name = `${a.round.cfg.id} at ${Math.round(a.round.dist)} m`;
      if (inView()) bad.push(name + ' popped up in view');
      let t = 1 / 60;
      while (!(inView() && scene.vessel.fade >= 0.5) && t < 5) { scene.update(1 / 60); t += 1 / 60; }
      times.push(t);
      if (t > 2) bad.push(`${name} took ${t.toFixed(1)} s`);
      if (Math.abs(scene.vessel.az) > 0.9) bad.push(name + ' is too far round the horizon');
    }
    return { bad, median: times.sort((x, y) => x - y)[75] };
  });
  assert.deepStrictEqual(r.bad, []);
  assert.ok(r.median < 0.8, `usually takes ${r.median.toFixed(2)} s`);
});

test('stacked lights stay separate in haze and fog, with a dark gap between them', {}, async (page) => {
  const r = await page.evaluate(() => {
    const { scene, app } = window.__nightwatch, bad = [];
    const { haze, fog } = window.NW.FOG_VIS, vis = { haze, fog };
    app.settings.range = 'horizon';
    scene.moon = 0; // no hull behind the lights
    const lum = (x, y) => {
      const p = scene.ctx.getImageData(Math.round(x * scene.dpr), Math.round(y * scene.dpr), 1, 1).data;
      return (Math.max(p[0], p[1], p[2]) * p[3]) / 255;
    };
    for (const id of ['nuc-stopped', 'pilot-underway', 'ram-stopped']) for (const fog of Object.keys(vis)) {
      app.settings.fog = fog;
      scene.fogK = 1 / vis[fog];
      const round = { cfg: window.NW.Vessels.CONFIGS.find((c) => c.id === id), beta: 50, dist: 5000 };
      app.placeRound(round);
      scene.vessel = scene.old = null;
      scene.show(round);
      for (let i = 0; i < 160; i++) scene.update(0.05);
      scene.render();
      const [a, b] = scene.collectLights().map((l) => scene.project(l.w)); // the top two of the stack
      const gap = lum((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), light = Math.min(lum(...a), lum(...b));
      if (!(gap < light * 0.5)) bad.push(`${id} in ${fog}: gap ${gap.toFixed(0)}, light ${light.toFixed(0)}`);
    }
    return bad;
  });
  assert.deepStrictEqual(r, []);
});

// Where the head-on red and green are drawn, for every vessel that shows both.
const headOnPairs = (page) => page.evaluate(() => {
  const { scene } = window.__nightwatch, V = window.NW.Vessels, out = [];
  for (const cfg of V.CONFIGS) {
    scene.vessel = scene.old = null;
    scene.show({ cfg, beta: 0, dist: (cfg.dist[0] + cfg.dist[1]) / 2 });
    for (let i = 0; i < 60; i++) scene.update(0.05);
    const lights = scene.collectLights(), was = lights.map((l) => scene.project(l.w)), now = was.slice();
    scene.splitPairs(lights, now);
    lights.forEach((l, i) => {
      const r = i + 1;
      if (l.k !== 'stbd' || !lights[r] || lights[r].k !== 'port') return;
      out.push({ id: cfg.id, gap: Math.hypot(now[i][0] - now[r][0], now[i][1] - now[r][1]), greenOnLeft: now[i][0] < now[r][0], moved: now[i] !== was[i] });
    });
  }
  return out;
});
for (const [name, width, height, moved] of [['desktop', 1280, 800, ['sail-tricolor']], ['phone', 390, 780, ['sail-tricolor']]]) {
  test(`head-on red and green never blend into white (${name})`, { width, height }, async (page) => {
    const pairs = await headOnPairs(page);
    assert.ok(pairs.length > 10);
    for (const p of pairs) assert.ok(p.gap > 2.9 && p.greenOnLeft, `${p.id}: ${p.gap.toFixed(1)} px apart, green on the left: ${p.greenOnLeft}`);
    assert.deepStrictEqual(pairs.filter((p) => p.moved).map((p) => p.id), moved, 'only these should need spreading');
  });
}

test('left running 20 minutes: hull stays on the water, boat keeps her distance', { settings: { sea: 50 } }, async (page) => {
  const r = await page.evaluate(() => {
    const { scene, app } = window.__nightwatch;
    // A vessel coming straight at you is the worst case for drifting closer.
    let round;
    for (let i = 0; i < 3000; i++) { round = app.quiz.newRound(); if (round.beta === 0 && round.cfg.making) break; }
    round.dist = 3000;
    scene.show(round);
    let heave = 0;
    for (let i = 0; i < 20 * 60 * 20; i++) {
      scene.update(0.05);
      for (const b of scene.vessel.bodies) heave = Math.max(heave, Math.abs(b.heave));
    }
    return { heave, metres: scene.rangeNm() * 1852 };
  });
  assert.ok(r.heave < 0.35, `hull moved ${r.heave.toFixed(2)} m off the flat sea`);
  assert.ok(r.metres > 600, `boat drifted to ${r.metres.toFixed(0)} m`);
});

test('guide, settings and About open; beer, feedback and handbook links are right', {}, async (page) => {
  await page.click('#modeBtn');
  assert.ok(await page.isVisible('#settings'));
  await page.keyboard.press('Escape');
  await page.keyboard.press('g');
  assert.ok(await page.isVisible('#guide'));
  await page.keyboard.press('Escape');
  await page.click('.about-link');
  assert.ok(await page.isVisible('#about'));
  assert.strictEqual(await page.getAttribute('#aboutKofi', 'href'), 'https://ko-fi.com/nightwatchlights');
  assert.match(await page.getAttribute('#aboutFeedback', 'href'), /^https:\/\/forms\.gle\//);
  for (const panel of ['#guide', '#about', '#welcome']) {
    assert.match(await page.getAttribute(`${panel} [data-handbook]`, 'href'), /^https:\/\/navcen\.uscg\.gov\/.*\.pdf#page=41$/);
  }
});

test('first visit: a welcome waits for Start, opens the guide on top, and does not come back', { welcome: true }, async (page) => {
  assert.ok(await page.isVisible('#welcome'));
  await page.keyboard.press('1'); // must not answer the question behind it
  assert.strictEqual(await page.textContent('#statScore'), '0/0');
  await page.click('#welcomeGuide');
  assert.ok(await page.isVisible('#guide'));
  await page.keyboard.press('Escape');
  assert.ok(await page.isVisible('#welcome') && !(await page.isVisible('#guide')));
  await page.keyboard.press('Enter');
  assert.ok(!(await page.isVisible('#welcome')));
  await page.reload();
  await page.waitForFunction(() => window.__nightwatch);
  assert.ok(!(await page.isVisible('#welcome')));
});

test('a player with saved settings never sees the welcome', { welcome: true, settings: { fog: 'haze' } }, async (page) => {
  assert.ok(!(await page.isVisible('#welcome')));
});

test('phone size: nothing runs off the side, all four answers on screen', { width: 390, height: 780 }, async (page) => {
  const r = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - window.innerWidth,
    bottoms: [...document.querySelectorAll('.opt')].map((b) => b.getBoundingClientRect().bottom),
  }));
  assert.ok(r.over <= 0, `page is ${r.over}px too wide`);
  assert.ok(Math.max(...r.bottoms) <= 780, 'an answer is below the bottom of the screen');
});

// Plays vessels at one window size and lists anything the player needs but can't see.
const outOfView = (page) => page.evaluate(() => {
  const { app: a } = window.__nightwatch, body = a.$.body, bad = new Set();
  body.scrollTo = (o) => { body.scrollTop = o.top; }; // no smooth scrolling, so positions are final
  const seen = (e) => {
    const r = e.getBoundingClientRect(), box = (body.contains(e) ? body : a.$.card).getBoundingClientRect();
    return r.height > 0 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.bottom <= window.innerHeight;
  };
  a.quiz.setPool(3, 'inland');
  for (let i = 0; i < 60; i++) {
    a.vesselCount = 0;
    a.nextRound();
    a.round.questions.forEach((q, k) => {
      const last = k === a.round.questions.length - 1;
      if (![...a.$.options.children].every(seen)) bad.add('an answer');
      a.answer(i % 2 ? q.correct : (q.correct + 1) % q.options.length);
      a.showVerdict(last);
      if (!seen(a.$.next)) bad.add('Next');
      if (!seen(a.$.verdict)) bad.add('the verdict');
      if (!last) a.next();
    });
  }
  return [...bad];
});
for (const [name, width, height] of [['short window', 1280, 560], ['phone', 390, 664], ['small phone', 375, 553], ['phone on its side', 844, 340], ['small phone on its side', 667, 331]]) {
  test(`${name} (${width} x ${height}): answers, verdict and Next all in view`, { width, height }, async (page) => {
    assert.deepStrictEqual(await outOfView(page), []);
  });
}

test('zoom: no buttons on screen; the wheel and the + and - keys still work', {}, async (page) => {
  const zoom = () => page.evaluate(() => window.__nightwatch.scene.zoom);
  assert.strictEqual(await page.locator('#zoomIn, #zoomOut').count(), 0);
  await page.keyboard.press('+');
  assert.ok(Math.abs((await zoom()) - 0.65) < 1e-9, '+ should zoom in');
  await page.keyboard.press('-');
  assert.ok(Math.abs((await zoom()) - 0.5) < 1e-9, '- should zoom back out');
  await page.evaluate(() => document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true })));
  assert.ok((await zoom()) > 0.5, 'scrolling up should zoom in');
});

(async () => {
  const browser = await launch();
  let failed = 0;
  for (const t of tests) {
    const { page, errors, close } = await open(browser, t.opts);
    try {
      await t.fn(page);
      assert.deepStrictEqual(errors, [], 'errors in the page');
      console.log('  ok    ' + t.name);
    } catch (e) {
      failed++;
      console.log('  FAIL  ' + t.name + '\n        ' + e.message.split('\n').join('\n        '));
    }
    await close();
  }
  await browser.close();
  console.log(failed ? `\n${failed} of ${tests.length} failed` : `\nAll ${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();

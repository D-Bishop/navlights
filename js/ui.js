/*
 * Quiz flow, card UI, settings, guide, and the top-down arc diagram.
 */
(function () {
  'use strict';
  const NW = (window.NW = window.NW || {});
  const V = NW.Vessels;
  const DEG = Math.PI / 180;
  const LS_KEY = 'nightwatch.v1';

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  function load() {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; }
  }
  function save(data) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch (e) { /* private mode etc. */ }
  }
  const rgba = (rgb, a) => `rgba(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)},${a})`;

  function lightDot(l) {
    const c = V.lightColor(l);
    const d = el('span', 'dot' + (l.k === 'allround' ? ' ring' : '') + (V.lightHz(l) ? ' flash' : ''));
    d.style.setProperty('--c', V.COLORS[c].css);
    return d;
  }

  // ---------------------------------------------------------------- top-down diagram
  function drawDiagram(canvas, cfg, beta) {
    const css = canvas.clientWidth || 200;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(css * dpr);
    canvas.height = Math.round(css * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, css, css);
    const cx = css / 2, cy = css / 2;
    const R = css * 0.36;

    ctx.strokeStyle = 'rgba(170,190,220,0.12)';
    ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    const kinds = new Set();
    const rings = [];
    for (const b of cfg.bodies) for (const l of b.lights) {
      if (l.k === 'allround') { if (!rings.includes(V.lightColor(l))) rings.push(V.lightColor(l)); } else kinds.add(l.k);
    }
    const radius = { masthead: R, stern: R * 0.8, stbd: R * 0.8, port: R * 0.8, towing: R * 0.6, special: R * 0.62 };
    for (const k of ['masthead', 'stern', 'towing', 'special', 'stbd', 'port']) {
      if (!kinds.has(k)) continue;
      const K = V.KINDS[k];
      const rgb = V.COLORS[K.c].rgb;
      const on = V.arcHard({ k }, beta);
      const a0 = (K.center - K.half - 90) * DEG, a1 = (K.center + K.half - 90) * DEG;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius[k], a0, a1);
      ctx.closePath();
      ctx.fillStyle = rgba(rgb, on ? 0.24 : 0.07);
      ctx.fill();
      ctx.strokeStyle = rgba(rgb, on ? 0.75 : 0.22);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    rings.forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.06 + i * 4, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(V.COLORS[c].rgb, 0.7);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Vessel (bow up).
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.quadraticCurveTo(7, -8, 6, 4); ctx.lineTo(5, 14); ctx.lineTo(-5, 14); ctx.lineTo(-6, 4); ctx.quadraticCurveTo(-7, -8, 0, -17);
    ctx.fillStyle = '#d9e1ec';
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(200,210,225,0.55)';
    ctx.font = '600 8.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BOW', cx, cy - 25);

    // You: a dot on the outer ring, labeled along the ring so it never leaves the canvas.
    const sb = Math.sin(beta * DEG), cb = Math.cos(beta * DEG);
    const ro = R * 1.22;
    const ox = cx + sb * ro, oy = cy - cb * ro;
    ctx.strokeStyle = 'rgba(255,210,138,0.55)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(cx + sb * 22, cy - cb * 22); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd28a';
    ctx.fill();
    ctx.font = '600 11px -apple-system, system-ui, sans-serif';
    ctx.fillText('you', ox + cb * 17, oy + sb * 17);
  }

  // Sea slider 0–100 → wave scale: 0 glassy (0.1), 50 moderate (1.0), 100 rough (2.0).
  const seaScale = (v) => (v <= 50 ? 0.1 + 0.9 * (v / 50) : 1 + (v - 50) / 50);
  const seaName = (v) => (v < 15 ? 'glassy calm' : v < 38 ? 'light swell' : v < 63 ? 'moderate' : v < 85 ? 'rough' : 'heavy');

  // Points: each question has a base value, multiplied by how far off she is.
  const BASE_POINTS = { id: 100, heading: 50, extra: 50 };
  const rangeMult = (nm) => 1 + Math.min(nm, 6); // capped so a 12 nm hull-down ship isn't worth a whole session

  // Haze brings vessels in closer, so on distance alone it would pay about a sixth less than clear air. This more than
  // makes up for it, at every distance setting (a test checks). Fog still pays by distance alone.
  const FOG_MULT = { clear: 1, haze: 1.25, fog: 1 };

  // Meteorological visibility for each fog setting (meters).
  const FOG_VIS = { clear: Infinity, haze: 9000, fog: 1500 };
  NW.FOG_VIS = FOG_VIS; // the tests read it from here
  // Roughly how far off vessels are under each pair of settings, in nautical miles: where about 8 in 10 of them fall, or
  // one number where they hardly vary. Shown beside Distance. A test compares these with real rounds, so update them if placement changes.
  const EXPECT_NM = {
    clear: { near: [1], mixed: [2, 7], horizon: [4, 11] },
    haze: { near: [1], mixed: [1, 5], horizon: [3, 6] },
    fog: { near: [0.7], mixed: [0.7], horizon: [0.7] },
  };
  NW.EXPECT_NM = EXPECT_NM;
  // Link a rule label ("Rule 24(a), 24(e)", "Inland Rule 24(c)") to its place on the USCG amalgamated rules page.
  // Anchor ids on that page are case-sensitive: #Rule25 has a capital R, the rest are lower case.
  const RULES_URL = 'https://navcen.uscg.gov/navigation-rules-amalgamated';
  const ruleUrl = (label) => {
    if (/Annex V/i.test(label)) return RULES_URL + '#Annex5';
    const m = /Rule\s+(\d+)/.exec(label);
    if (!m) return RULES_URL;
    return RULES_URL + (m[1] === '25' ? '#Rule25' : '#rule' + m[1]);
  };
  // What each difficulty sets. Hard uses Haze, not Fog, because fog brings vessels in close. It uses an even mix because
  // realistic traffic would hardly ever deal the rare vessels. Rules aren't here: they depend on where you sail.
  const PRESETS = {
    easy: { level: 1, traffic: 'real', fog: 'clear', range: 'near', moon: 50, sea: 25 },
    medium: { level: 2, traffic: 'real', fog: 'clear', range: 'mixed', moon: 15, sea: 50 },
    hard: { level: 3, traffic: 'even', fog: 'haze', range: 'horizon', moon: 0, sea: 75 },
  };
  const MODE_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard', mine: 'My mix' };
  const TUNED = Object.keys(PRESETS.easy); // the settings a difficulty covers
  const pickTuned = (st) => Object.fromEntries(TUNED.map((k) => [k, st[k]]));
  const moonName = (v) => (v < 12 ? 'new moon' : v < 45 ? 'dim' : v < 75 ? 'half moon' : 'full moon');
  // One plain line saying what the current settings give you, so a difficulty never hides why it is hard.
  const describe = (st) => [
    ['Common vessels', 'Common and working vessels', 'Every kind of vessel'][st.level - 1] + (st.traffic === 'even' ? ', evenly mixed' : ''),
    st.fog === 'fog' ? 'close in fog' : { near: 'close', mixed: 'near and far', horizon: 'far off' }[st.range] + (st.fog === 'haze' ? ' in haze' : ' in clear air'),
    moonName(st.moon) === 'dim' ? 'dim moon' : moonName(st.moon),
    seaName(st.sea) + (st.sea < 38 ? '' : ' sea'),
  ].join(', ');

  const ROUND_VESSELS = 10; // vessels per round; the recap follows the last one
  const pointsFor = (kind, nm, fog) => Math.max(5, Math.round((BASE_POINTS[kind] * rangeMult(nm) * FOG_MULT[fog]) / 5) * 5);

  // The next step up, offered on the recap after a strong round. Easy leads to Medium and Medium to Hard. On My mix, one
  // of the player's own settings gets harder: first which vessels, then how far off, then haze. Null at the top.
  const LEVEL_UP_PCT = 80;
  const QUIET_ROUNDS = 3; // after a no, this many rounds pass without asking
  const nextStep = (st) => {
    const level = (mode, what) => ({ set: { mode, ...PRESETS[mode] }, title: `Ready for ${MODE_NAMES[mode]}?`, what, yes: `Play on ${MODE_NAMES[mode]}`, no: `Stay on ${MODE_NAMES[st.mode]}` });
    const own = (key, value, title, change, yes) => ({ set: { [key]: value }, title, change, yes, no: 'Keep my mix' });
    if (st.mode === 'easy') return level('medium', 'Adds working vessels, some of them far off, with a dimmer moon and a bigger sea.');
    if (st.mode === 'medium') return level('hard', 'Every kind of vessel, far off in haze, with a new moon and a rough sea.');
    if (st.mode === 'hard') return null;
    if (st.level === 1) return own('level', 2, 'Ready for working vessels?', ['Vessels', 'Basics', '+ Working'], 'Add them');
    if (st.level === 2) return own('level', 3, 'Ready for every kind of vessel?', ['Vessels', '+ Working', 'Everything'], 'Add them');
    if (st.fog === 'fog') return null; // fog sets the distance, so there is nothing left to step up
    if (st.range === 'near') return own('range', 'mixed', 'Ready for some distance?', ['Distance', 'Near', 'Mixed'], 'Move them out');
    if (st.range === 'mixed') return own('range', 'horizon', 'Ready to look farther out?', ['Distance', 'Mixed', 'Far'], 'Move them out');
    if (st.fog === 'clear') return own('fog', 'haze', 'Ready for some haze?', ['Fog', 'Clear', 'Haze'], 'Add haze');
    return null;
  };
  // What a round was played on. A round that mixed these doesn't show you're ready for the next step.
  const playedOn = (st) => [st.level, st.traffic, st.fog, st.range].join();

  // ---------------------------------------------------------------- app
  class App {
    constructor(scene) {
      this.scene = scene;
      const saved = load();
      this._gcq = [];
      // `mode` is the chosen difficulty and `mine` the player's own mix. New visitors start on Easy, with International
      // rules. Settings saved before v2.9 have no mode: they become My mix, unchanged, with the drawer open so the
      // familiar controls are in view.
      this.settings = saved.settings
        ? Object.assign({ rules: 'inland', ...PRESETS.medium, level: 1, mode: 'mine', drawer: !saved.settings.mode }, saved.settings)
        : { rules: 'intl', ...PRESETS.easy, mode: 'easy', drawer: false };
      if (!(this.settings.fog in FOG_VIS)) this.settings.fog = 'fog'; // saved before v2.7.4, when there was also a Thick
      if (PRESETS[this.settings.mode]) Object.assign(this.settings, PRESETS[this.settings.mode]);
      else { this.settings.mode = 'mine'; this.settings.mine = pickTuned(this.settings); }
      this.stats = Object.assign({ answered: 0, correct: 0, streak: 0, best: 0, points: 0, history: [] }, saved.stats);
      if (!Array.isArray(this.stats.history)) this.stats.history = [];
      this.game = { asked: 0, correct: 0, points: 0, missed: new Map() };
      this.shownPoints = this.stats.points;
      this.quiz = new NW.Quiz();
      this.quiz.setPool(this.settings.level, this.settings.rules);
      this.quiz.setTraffic(this.settings.traffic);
      this.vesselCount = 0;

      this.$ = {
        card: $('card'), body: $('cardBody'), qCount: $('qCount'), qRange: $('qRange'), prompt: $('prompt'),
        options: $('options'), feedback: $('feedback'), verdict: $('verdict'), why: $('why'),
        reveal: $('reveal'), rvTitle: $('rvTitle'), rvRule: $('rvRule'), rvShows: $('rvShows'), rvTip: $('rvTip'),
        rvAlso: $('rvAlso'), rvLights: $('rvLights'), diagram: $('diagram'), next: $('nextBtn'), hint: $('hint'),
        score: $('statScore'), streak: $('statStreak'), settings: $('settings'), modeBtn: $('modeBtn'),
        modeLabel: $('modeLabel'), guide: $('guide'), guideList: $('guideList'), moonRange: $('moonRange'),
        moonHint: $('moonHint'), bestHint: $('bestHint'), about: $('about'), recap: $('recap'), welcome: $('welcome'),
        points: $('statPoints'), ptsPop: $('ptsPop'), seaRange: $('seaRange'), seaHint: $('seaHint'),
      };
      scene.moon = this.settings.moon / 100;
      scene.waves.scale = seaScale(this.settings.sea);
      scene.fogK = 1 / FOG_VIS[this.settings.fog];
      this.bind();
      this.applySettingsUI();
      this.renderStats(false);
      this.buildGuide();
      this.nextRound();
      this.greet(saved);
    }

    persist() { save({ settings: this.settings, stats: this.stats }); }

    // ------------------------------------------------------------ rounds
    nextRound() {
      this.round = this.quiz.newRound();
      this.placeRound(this.round);
      this.qi = 0;
      this.vesselCount++;
      this.scene.show(this.round);
      // Held for the whole vessel: a distance that ticks says she's moving, and which way.
      this.nm = this.scene.rangeNm();
      this.$.reveal.hidden = true;
      this.renderQuestion();
    }

    // Decide how far off she is: normal range, or out past your horizon (hull-down), and
    // never so far that a light you need is too faint to tell its color.
    placeRound(round) {
      const vis = FOG_VIS[this.settings.fog];
      const readable = NW.Vessels.readableRangeM(round.cfg, round.beta, 1 / vis);
      const mode = this.settings.range;
      const canHorizon = vis > 5000;
      round.horizon = false;
      if (canHorizon && (mode === 'horizon' || (mode === 'mixed' && Math.random() < 0.45))) {
        // Sink her until her lowest visible light sits just over the horizon, so the swell
        // hides it now and then.
        const { REFF, DH } = NW.HORIZON;
        const lows = NW.QuizUtil.visibleLights(round.cfg, round.beta).map((l) => l.p[1]);
        const hLow = Math.min(...lows);
        const margin = 0.45 + 0.35 * this.scene.waves.scale;
        const d = DH + Math.sqrt(2 * REFF * Math.max(0.25, hLow - margin));
        // ...but only as far as her weakest light can still be read.
        const dh = Math.min(d, readable);
        if (dh <= vis * 1.4 && dh >= DH) { round.dist = dh; round.horizon = true; }
      }
      // Far asked for but fog or haze hides the horizon: put her at the far edge of what you can see
      // (not a random nearer spot), so Far always means "as far out as the air allows".
      if (mode === 'horizon' && !round.horizon && Number.isFinite(vis)) round.dist = vis * 0.85;
      if (mode === 'near' && !round.horizon) round.dist = Math.min(round.dist, 2200);
      if (!round.horizon && Number.isFinite(vis)) round.dist = Math.min(round.dist, vis * 0.85);
      round.dist = Math.max(350, Math.min(round.dist, readable));
    }

    renderQuestion() {
      const q = this.round.questions[this.qi];
      this.answered = false;
      this.$.qCount.textContent = `Vessel ${this.vesselCount} of ${ROUND_VESSELS}`;
      this.$.prompt.textContent = q.prompt;
      this.$.options.replaceChildren(...q.options.map((text, i) => {
        const b = el('button', 'opt');
        b.type = 'button';
        b.append(el('kbd', null, String(i + 1)), el('span', null, text));
        b.addEventListener('click', () => this.answer(i));
        return b;
      }));
      this.$.feedback.hidden = true;
      this.$.next.hidden = true;
      this.$.hint.hidden = false;
      this.$.body.scrollTop = 0;
      this.updateMeta();
    }

    answer(i) {
      if (this.answered) return;
      const q = this.round.questions[this.qi];
      if (i < 0 || i >= q.options.length) return;
      this.answered = true;
      const ok = i === q.correct;
      const s = this.stats;
      const nm = this.nm;
      const pts = ok ? pointsFor(q.kind, nm, this.settings.fog) : 0;
      this.dismissHint();
      this.track(q, ok, nm);
      this.game.asked++;
      this.game.on = this.game.on || playedOn(this.settings);
      if (this.game.on !== playedOn(this.settings)) this.game.switched = true;
      if (ok) { this.game.correct++; this.game.points += pts; } else {
        const key = this.round.cfg.title, m = this.game.missed.get(key) || { n: 0, rule: this.round.cfg.rule };
        m.n++; this.game.missed.set(key, m);
      }
      s.answered++;
      if (ok) { s.correct++; s.streak++; s.best = Math.max(s.best, s.streak); s.points += pts; } else s.streak = 0;
      this.persist();
      this.renderStats(true);
      if (pts) {
        this.$.ptsPop.textContent = `+${pts}`;
        this.bump(this.$.ptsPop, 'go');
      }

      [...this.$.options.children].forEach((b, j) => {
        b.disabled = true;
        if (j === q.correct) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
        else b.classList.add('dim');
      });

      const last = this.qi === this.round.questions.length - 1;
      this.$.verdict.className = 'verdict ' + (ok ? 'ok' : 'bad');
      this.$.verdict.textContent = ok ? 'Correct.' : `Not quite — the answer is “${q.options[q.correct]}.”`;
      if (ok) {
        this.$.verdict.append(el('span', 'pts', `+${pts} points`));
        const air = FOG_MULT[this.settings.fog];
        this.$.verdict.append(el('span', 'pts-calc', `(${BASE_POINTS[q.kind]} × ${rangeMult(nm).toFixed(2)} for ${nm.toFixed(2)} nm${air > 1 ? ` × ${air} for ${this.settings.fog}` : ''})`));
      }
      const why = q.kind === 'id' && last ? '' : q.explain;
      this.$.why.textContent = why;
      this.$.why.hidden = !why;
      this.$.feedback.hidden = false;
      this.$.hint.hidden = true;

      if (last) this.showReveal();
      this.$.next.textContent = last ? (this.vesselCount >= ROUND_VESSELS ? 'See results →' : 'Next vessel →') : 'Next question →';
      this.$.next.hidden = false;
      this.$.next.focus({ preventScroll: true });
      requestAnimationFrame(() => this.showVerdict(last));
    }

    // Bring the verdict into view inside the card: at the top when the reveal follows it, otherwise only as far as
    // it takes to read it, so your answer stays in view above.
    showVerdict(last) {
      const { body, feedback } = this.$;
      const top = feedback.offsetTop - 14, needed = feedback.offsetTop + feedback.offsetHeight + 14 - body.clientHeight;
      body.scrollTo({ top: Math.max(0, last ? top : Math.min(top, needed)), behavior: 'smooth' });
    }

    next() {
      if (!this.answered) return;
      if (this.qi < this.round.questions.length - 1) {
        this.qi++;
        this.renderQuestion();
      } else if (this.vesselCount >= ROUND_VESSELS) {
        this.showRecap();
      } else {
        this.nextRound();
      }
    }

    // ------------------------------------------------------------ recap
    showRecap() {
      const g = this.game, h = this.stats.history;
      const pct = g.asked ? Math.round((100 * g.correct) / g.asked) : 0;
      const prev = h.slice(-10);
      h.push({ pct, correct: g.correct, asked: g.asked, points: g.points });
      if (h.length > 30) h.splice(0, h.length - 30);
      this.persist();
      $('recapBig').textContent = `${g.correct}/${g.asked}`;
      $('recapPct').textContent = `${pct}% correct`;
      $('recapPoints').textContent = `${g.points.toLocaleString()} points this round · best streak ${this.stats.best}`;
      const avgPrev = prev.length ? Math.round(prev.reduce((a, r) => a + r.pct, 0) / prev.length) : null;
      const best = Math.max(...h.map((r) => r.pct));
      let trend;
      if (avgPrev === null) trend = 'First round done. Play another and your progress shows up here.';
      else {
        const d = pct - avgPrev;
        trend = `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)} vs your average of ${avgPrev}% over your last ${prev.length} round${prev.length > 1 ? 's' : ''}. Best so far: ${best}%.`;
      }
      $('recapTrend').textContent = trend;
      const bars = $('recapBars');
      const showBars = h.length >= 2;
      bars.toggleAttribute('hidden', !showBars); // an <svg> has no .hidden property
      if (showBars) {
        const last = h.slice(-12), bw = 300 / 12;
        bars.innerHTML = last.map((r, i) => {
          const hh = Math.max(2, (r.pct / 100) * 50), x = (12 - last.length + i) * bw + 3;
          return `<rect x="${x.toFixed(1)}" y="${(52 - hh).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${hh.toFixed(1)}" rx="2" fill="${i === last.length - 1 ? '#f3bd6a' : '#4a5a74'}"/>`;
        }).join('');
      }
      const miss = [...g.missed.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 4);
      $('recapMissWrap').hidden = !miss.length;
      $('recapMiss').replaceChildren(...miss.map(([title, m]) => {
        const li = el('li', null, title + (m.n > 1 ? ` ×${m.n}` : '') + ' ');
        const a = el('a', 'rule-chip rule-link', m.rule);
        a.href = ruleUrl(m.rule); a.target = '_blank'; a.rel = 'noopener noreferrer';
        li.append(a);
        return li;
      }));
      $('recapBeer').hidden = pct < 70;
      try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: `round/done-${Math.floor(pct / 10) * 10}`, title: 'round done', event: true }); } catch (e) { /* ignore */ }
      this.toggleSettings(false);
      this.$.recap.hidden = false;
      this.$.recap.firstElementChild.scrollTop = 0;
      this.showOffer(pct);
    }

    // After a strong round, offer the next step in place of the Play another round button.
    showOffer(pct) {
      const g = this.game, st = this.settings;
      const strong = pct >= LEVEL_UP_PCT && !g.switched && g.on === playedOn(st);
      const quiet = this.stats.quiet > 0;
      if (quiet) { this.stats.quiet--; this.persist(); }
      const step = this.offer = strong && !quiet ? nextStep(st) : null;
      $('recapOffer').hidden = !step;
      $('recapPlay').hidden = !!step;
      if (!step) { $('recapAgain').focus(); return; }
      $('offerTitle').textContent = step.title;
      if (step.change) {
        const [name, from, to] = step.change;
        $('offerWhat').replaceChildren(`${name}: ${from} → `, el('b', null, to), '. Nothing else changes.');
      } else $('offerWhat').textContent = step.what;
      $('offerYes').textContent = step.yes;
      $('offerNo').textContent = step.no;
      // Not on a button: a second press of Enter after See results would choose for you.
      $('offerTitle').focus({ preventScroll: true });
    }

    takeOffer(yes) {
      if (yes) {
        Object.assign(this.settings, this.offer.set);
        if (this.settings.mode === 'mine') this.keepAsMine();
        this.applyToGame();
      } else {
        this.stats.quiet = QUIET_ROUNDS;
        this.persist();
      }
      this.playAgain();
    }

    playAgain() {
      this.$.recap.hidden = true;
      this.game = { asked: 0, correct: 0, points: 0, missed: new Map() };
      this.vesselCount = 0;
      this.nextRound();
    }

    showReveal() {
      const { cfg, beta, alsoLike } = this.round;
      this.scene.revealTarget = 1;
      this.$.rvTitle.textContent = cfg.title;
      this.$.rvRule.textContent = cfg.rule;
      this.$.rvRule.href = ruleUrl(cfg.rule);
      this.$.rvRule.title = 'Read this rule at navcen.uscg.gov';
      this.$.rvShows.textContent = cfg.shows;
      const tips = [];
      if (cfg.mnemonic) tips.push(`“${cfg.mnemonic}”`);
      if (cfg.tip) tips.push(cfg.tip);
      if (cfg.note) tips.push(cfg.note);
      if (this.round.horizon) tips.push('She was hull-down — past your horizon, so the earth’s curve hid her hull and the swell kept swallowing her lowest lights. Keep watching: a light that blinks out may just be behind a wave.');
      this.$.rvTip.textContent = tips.join(' ');
      this.$.rvTip.hidden = !tips.length;
      if (alsoLike && alsoLike.length) {
        const names = alsoLike.map((a) => V.ANSWERS[a].name.toLowerCase());
        this.$.rvAlso.textContent = `Heads-up: from the right angle, these same lights could also be a ${names.join(', or a ')}. Only one of your choices fit — at sea, keep watching until she shows more.`;
        this.$.rvAlso.hidden = false;
      } else this.$.rvAlso.hidden = true;

      const items = [];
      for (const b of cfg.bodies) {
        for (const l of b.lights) {
          const seen = V.arcHard(l, beta);
          const li = el('li', seen ? '' : 'off');
          const name = (b.tow ? 'Tow: ' : '') + V.lightName(l);
          li.title = `${name} — ${seen ? 'visible from where you are' : 'hidden from where you are'}`;
          li.append(lightDot(l), el('span', null, name));
          items.push(li);
        }
      }
      this.$.rvLights.replaceChildren(...items);
      this.$.reveal.hidden = false;
      drawDiagram(this.$.diagram, cfg, beta);
    }

    updateMeta() {
      const nm = this.nm;
      const q = this.round && this.round.questions[this.qi];
      this.$.qRange.textContent = nm ? `${nm.toFixed(2)} nm` + (q ? ` · worth ${pointsFor(q.kind, nm, this.settings.fog)} points` : '') : '';
    }

    tick(dt) {
      // Count the points display up toward the real total.
      const target = this.stats.points;
      if (this.shownPoints !== target) {
        const step = Math.max(1, Math.abs(target - this.shownPoints) * Math.min(1, dt * 6));
        this.shownPoints = target > this.shownPoints ? Math.min(target, this.shownPoints + step) : Math.max(target, this.shownPoints - step);
        this.$.points.textContent = Math.round(this.shownPoints).toLocaleString();
      }
    }

    renderStats(bump) {
      const s = this.stats;
      const score = `${s.correct}/${s.answered}`;
      if (bump && this.$.score.textContent !== score) this.bump(this.$.score);
      if (bump && this.$.streak.textContent !== String(s.streak) && s.streak > 0) this.bump(this.$.streak);
      this.$.score.textContent = score;
      this.$.streak.textContent = String(s.streak);
      if (bump && Math.round(this.shownPoints) !== s.points) this.bump(this.$.points);
      if (!bump) { this.shownPoints = s.points; this.$.points.textContent = s.points.toLocaleString(); }
      this.$.bestHint.textContent = s.best ? `Best streak ${s.best}` : '';
    }

    bump(node, cls = 'bump') {
      node.classList.remove(cls);
      void node.offsetWidth;
      node.classList.add(cls);
    }

    // ------------------------------------------------------------ settings & guide
    applySettingsUI() {
      const st = this.settings;
      document.querySelectorAll('.seg').forEach((seg) => {
        const key = seg.dataset.setting;
        seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(st[key])));
      });
      this.$.modeLabel.replaceChildren(
        el('span', 'long', `${st.rules === 'inland' ? 'Inland' : 'International'} · ${MODE_NAMES[st.mode]}`),
        el('span', 'short', `${st.rules === 'inland' ? 'Inland' : 'Intl'} · ${MODE_NAMES[st.mode]}`),
      );
      $('modeSum').textContent = describe(st);
      $('drawer').hidden = !st.drawer;
      $('drawerBtn').setAttribute('aria-expanded', String(!!st.drawer));
      const nm = EXPECT_NM[st.fog][st.range];
      $('rangeHint').textContent = nm.length > 1 ? `${nm[0]} to ${nm[1]} nm` : `about ${nm[0]} nm`;
      // In Fog, Near, Mixed and Far all come out the same, so don't offer a choice. The player's pick is kept for when it lifts.
      const byFog = st.fog === 'fog';
      document.querySelector('[data-setting="range"]').hidden = byFog;
      $('rangeByFog').hidden = !byFog;
      this.$.moonRange.value = st.moon;
      this.$.moonHint.textContent = moonName(st.moon);
      this.$.seaRange.value = st.sea;
      this.$.seaHint.textContent = seaName(st.sea);
    }

    changeSetting(key, value) {
      if (key === 'level') value = Number(value);
      if (this.settings[key] === value) return;
      if (key === 'mode') { this.changeMode(value); return; }
      this.settings[key] = value;
      if (key !== 'rules') this.keepAsMine();
      this.applyToGame();
      this.redeal();
    }

    changeMode(mode) {
      const st = this.settings, before = JSON.stringify(pickTuned(st));
      st.mode = mode;
      if (mode === 'mine' && !st.mine) { st.mine = pickTuned(st); st.drawer = true; } // first time: start from here, with the controls in view
      Object.assign(st, PRESETS[mode] || st.mine);
      this.applyToGame();
      if (JSON.stringify(pickTuned(st)) !== before) this.redeal();
    }

    // Changing any single control makes the settings the player's own.
    keepAsMine() {
      this.settings.mode = 'mine';
      this.settings.mine = pickTuned(this.settings);
    }

    // Save the settings and pass them on to the scene, the quiz and the panel.
    applyToGame() {
      const st = this.settings;
      this.persist();
      this.scene.moon = st.moon / 100;
      this.scene.waves.scale = seaScale(st.sea);
      this.scene.fogK = 1 / FOG_VIS[st.fog];
      this.quiz.setTraffic(st.traffic);
      this.quiz.setPool(st.level, st.rules);
      this.buildGuide();
      this.applySettingsUI();
    }

    // A new vessel to suit new settings. She takes the place of an unfinished one, so trying settings doesn't use up the round.
    redeal() {
      const finished = this.answered && this.qi === this.round.questions.length - 1;
      if (finished && this.vesselCount >= ROUND_VESSELS) return; // the results come next; new settings start with the next round
      if (!finished) this.vesselCount--;
      this.nextRound();
    }

    buildGuide() {
      const all = V.configsFor(3, this.settings.rules);
      const order = [];
      for (const c of all) if (!order.includes(c.answer)) order.push(c.answer);
      const cards = [];
      for (const a of order) {
        for (const c of all.filter((x) => x.answer === a)) {
          const card = el('div', 'g-item');
          card.append(el('h4', null, c.title));
          const chip = el('a', 'rule-chip rule-link', c.rule + (c.level > this.settings.level ? ' · not in your deck' : ''));
          chip.href = ruleUrl(c.rule); chip.target = '_blank'; chip.rel = 'noopener noreferrer';
          card.append(chip);
          card.append(el('p', null, c.shows));
          if (c.mnemonic) { const p = el('p'); p.append(el('em', null, `“${c.mnemonic}”`)); card.append(p); }
          const dots = el('div', 'dots');
          for (const b of c.bodies) for (const l of b.lights) {
            const d = lightDot(l);
            d.title = (b.tow ? 'Tow: ' : '') + V.lightName(l);
            dots.append(d);
          }
          card.append(dots);
          cards.push(card);
        }
      }
      this.$.guideList.replaceChildren(...cards);
    }

    // Anonymous, cookie-free GoatCounter events (a no-op if the script is blocked or not loaded):
    //   ans/<kind>/<vessel>/<ok|miss>   which rules trip people up
    //   ctx/...                         whether conditions make it harder
    drainTrack() {
      if (this._gcBusy || !this._gcq.length) return;
      this._gcBusy = true;
      const path = this._gcq.shift();
      try { window.goatcounter.count({ path, title: path, event: true }); } catch (e) { /* ignore */ }
      setTimeout(() => { this._gcBusy = false; this.drainTrack(); }, 1200);
    }

    track(q, ok, nm) {
      try {
        const gc = window.goatcounter;
        if (!gc || !gc.count) return;
        const r = ok ? 'ok' : 'miss';
        const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const st = this.settings;
        const nmB = nm < 1 ? 'lt1' : nm < 3 ? '1to3' : nm < 6 ? '3to6' : '6plus';
        const seaB = st.sea < 25 ? 'calm' : st.sea < 65 ? 'moderate' : 'rough';
        const moonB = st.moon < 10 ? 'new' : st.moon < 40 ? 'dim' : st.moon < 75 ? 'half' : 'bright';
        // GoatCounter rate-limits bursts (HTTP 429), so events go out one at a time, about 1.2 s apart.
        const ev = (path) => { if (this._gcq.length < 30) this._gcq.push(path); this.drainTrack(); };
        ev(`ans/${q.kind}/${slug(this.round.cfg.title)}/${r}`);
        ev(`ctx/fog-${st.fog}/${r}`);
        ev(`ctx/dist-${nmB}/${r}`);
        ev(`ctx/sea-${seaB}_moon-${moonB}/${r}`);
        ev(`ctx/${st.rules}-level${st.level}/${r}`);
      } catch (e) { /* analytics must never break the game */ }
    }

    // First visit only: say what the game is. Anyone with a saved score or settings has played before and never sees it.
    // Add ?welcome=1 to the address to see it again.
    greet(saved) {
      let seen = !!(saved.settings || saved.stats);
      try { seen = seen || !!localStorage.getItem('nightwatch.welcomed'); } catch (e) { /* storage blocked */ }
      if (seen && !/[?&]welcome=1/.test(location.search)) { this.showHintOnce(); return; }
      this.$.welcome.hidden = false;
      $('welcomeStart').focus();
    }

    closeWelcome() {
      this.$.welcome.hidden = true;
      try { localStorage.setItem('nightwatch.welcomed', '1'); } catch (e) { /* ignore */ }
      $('welcomeStart').blur(); // so Enter and Space go back to the game
      this.showHintOnce(); // the settings pointer waits its turn
    }

    // One-time pointer at the settings chip for first-time visitors (shown at most twice).
    showHintOnce() {
      let n = 0;
      try { n = +localStorage.getItem('nightwatch.hint') || 0; } catch (e) { /* storage blocked */ }
      if (n >= 2 && !/[?&]hint=1/.test(location.search)) return;
      try { localStorage.setItem('nightwatch.hint', String(n + 1)); } catch (e) { /* ignore */ }
      this._hintTimer = setTimeout(() => {
        const hint = $('settingsHint'), r = this.$.modeBtn.getBoundingClientRect();
        hint.style.top = Math.round(r.bottom + 12) + 'px';
        hint.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
        hint.style.setProperty('--arrow', Math.round(r.width / 2) + 'px');
        hint.hidden = false;
        this._hintOff = setTimeout(() => this.dismissHint(), 14000);
      }, 2500);
    }

    dismissHint() {
      clearTimeout(this._hintTimer); clearTimeout(this._hintOff);
      const hint = $('settingsHint');
      if (hint && !hint.hidden) { hint.hidden = true; try { localStorage.setItem('nightwatch.hint', '2'); } catch (e) { /* ignore */ } }
    }

    toggleSettings(force) {
      const open = force != null ? force : this.$.settings.hidden;
      if (open) this.dismissHint();
      this.$.settings.hidden = !open;
      this.$.modeBtn.setAttribute('aria-expanded', String(open));
    }

    toggleGuide(force) {
      const open = force != null ? force : this.$.guide.hidden;
      this.$.guide.hidden = !open;
      if (open) { this.toggleSettings(false); $('guideClose').focus(); }
      else if (!this.$.welcome.hidden) $('welcomeStart').focus(); // the guide was opened from the welcome
    }

    toggleAbout(force) {
      const open = force != null ? force : this.$.about.hidden;
      this.$.about.hidden = !open;
      if (open) { this.toggleSettings(false); this.toggleGuide(false); $('aboutClose').focus(); }
    }

    zoomBy(f) {
      this.scene.zoom = Math.max(0.35, Math.min(3, this.scene.zoom * f));
    }

    bind() {
      this.$.next.addEventListener('click', () => this.next());
      this.$.modeBtn.addEventListener('click', (e) => { e.stopPropagation(); this.toggleSettings(); });
      $('settingsHintClose').addEventListener('click', () => this.dismissHint());
      $('welcomeStart').addEventListener('click', () => this.closeWelcome());
      $('welcomeGuide').addEventListener('click', () => this.toggleGuide(true));
      document.addEventListener('click', (e) => {
        if (!this.$.settings.hidden && !this.$.settings.contains(e.target)) this.toggleSettings(false);
      });
      document.querySelectorAll('.seg').forEach((seg) => {
        seg.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (b) this.changeSetting(seg.dataset.setting, b.dataset.v);
        });
      });
      this.$.moonRange.addEventListener('input', () => {
        this.settings.moon = Number(this.$.moonRange.value);
        this.keepAsMine();
        this.scene.moon = this.settings.moon / 100;
        this.applySettingsUI();
      });
      this.$.moonRange.addEventListener('change', () => this.persist());
      this.$.seaRange.addEventListener('input', () => {
        this.settings.sea = Number(this.$.seaRange.value);
        this.keepAsMine();
        this.scene.waves.scale = seaScale(this.settings.sea);
        this.applySettingsUI();
      });
      this.$.seaRange.addEventListener('change', () => this.persist());
      $('drawerBtn').addEventListener('click', () => {
        this.settings.drawer = !this.settings.drawer;
        this.persist();
        this.applySettingsUI();
      });
      $('resetBtn').addEventListener('click', () => {
        this.stats = { answered: 0, correct: 0, streak: 0, best: 0, points: 0, history: [] };
        this.game = { asked: 0, correct: 0, points: 0, missed: new Map() };
        this.persist();
        this.renderStats(false);
      });
      $('guideBtn').addEventListener('click', () => this.toggleGuide(true));
      $('recapAgain').addEventListener('click', () => this.playAgain());
      $('offerYes').addEventListener('click', () => this.takeOffer(true));
      $('offerNo').addEventListener('click', () => this.takeOffer(false));
      document.querySelectorAll('[data-open-about]').forEach((b) => b.addEventListener('click', () => this.toggleAbout(true)));
      $('aboutClose').addEventListener('click', () => this.toggleAbout(false));
      this.$.about.addEventListener('click', (e) => { if (e.target === this.$.about) this.toggleAbout(false); });
      $('guideClose').addEventListener('click', () => this.toggleGuide(false));
      this.$.guide.addEventListener('click', (e) => { if (e.target === this.$.guide) this.toggleGuide(false); });
      window.addEventListener('wheel', (e) => {
        if (e.target.closest('.card, .modal, .popover')) return;
        this.zoomBy(Math.exp(-e.deltaY * 0.0015));
      }, { passive: true });

      new ResizeObserver(() => this.updateFrame()).observe(this.$.card);
      window.addEventListener('resize', () => this.updateFrame());
      this.updateFrame();

      window.addEventListener('keydown', (e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (!this.$.about.hidden) {
          if (e.key === 'Escape') { e.preventDefault(); this.toggleAbout(false); }
          return;
        }
        if (!this.$.recap.hidden && this.offer) { // the player picks a button; Escape means no
          if (e.key === 'Escape') { e.preventDefault(); this.takeOffer(false); }
          return;
        }
        if (!this.$.recap.hidden) {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { if (e.target && e.target.tagName === 'A') return; e.preventDefault(); this.playAgain(); }
          return;
        }
        if (!this.$.guide.hidden) {
          if (e.key === 'Escape' || e.key === 'g' || e.key === 'G') { e.preventDefault(); this.toggleGuide(false); }
          return;
        }
        if (!this.$.welcome.hidden) { // below the guide, which can open on top of it
          if (e.key === 'Escape') { e.preventDefault(); this.closeWelcome(); }
          return; // Enter presses the focused button, Start
        }
        if (e.key === 'Escape') { this.toggleSettings(false); return; }
        const onButton = e.target && e.target.tagName === 'BUTTON';
        if (/^[1-4]$/.test(e.key)) { e.preventDefault(); this.answer(Number(e.key) - 1); return; }
        if ((e.key === 'Enter' || e.key === ' ') && !onButton) { e.preventDefault(); this.next(); return; }
        if (e.key === 'ArrowRight') { this.next(); return; }
        if (e.key === 'g' || e.key === 'G') { this.toggleGuide(true); return; }
        if (e.key === '+' || e.key === '=') { this.zoomBy(1.3); return; }
        if (e.key === '-' || e.key === '_') { this.zoomBy(1 / 1.3); }
      });
    }

    // Keep the vessel in the open sky/sea above the card.
    updateFrame() {
      const top = this.$.card.getBoundingClientRect().top;
      const H = window.innerHeight || 1;
      this.scene.targetFracY = Math.max(0.2, Math.min(0.4, (top / H) * 0.5 + 0.02));
    }
  }

  NW.App = App;
  NW.drawDiagram = drawDiagram;
})();

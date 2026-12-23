# Night Watch: the log

For whoever takes the next watch, human or AI. `README.md` says what the game does. This says why
it is the way it is, what has already been tried, and what is still open. Last updated Dec 23, 2026 (v2.6.3).

## The point of the game

Teach people to identify ships at night from their lights as they really look: far off, dim, moving,
half hidden by swell or haze, and not as they look in the rule book. Realism matters, but a round must be
answerable from what is on screen. When the two conflict, say so and let David decide.

## How we work

- David owns the repo and makes the decisions. Claude makes a branch and opens a pull request;
  **David merges**. Nothing goes straight to `main`.
- `main` is the live site (GitHub Pages, a minute or two after a merge).
- One topic per pull request. For each release, bump `NW.VERSION` in `js/main.js` and add a README entry.
- No build step and no dependencies in the game. It must still run by double-clicking `index.html`.
- Explain options with pros and cons, and push back when something looks wrong.

## How it fits together

| File | Job |
| --- | --- |
| `js/vessels.js` | The catalog: every vessel's lights (position, arc, color), shapes, rule text, how common she is, and how far her lights carry |
| `js/quiz.js` | Picks a vessel and an angle; rejects wrong answers that could show the same lights |
| `js/scene.js` | Vessel motion, camera, silhouettes, light glows, horizon hiding |
| `js/sea.js` | The WebGL sea and sky, and the wave model |
| `js/ui.js` | Everything the player touches, plus distance placement (`placeRound`), scoring and analytics |
| `js/main.js` | Startup, version, feedback link, frame-rate control |

In the browser console, `window.__nightwatch` gives `{ scene, app }`.

## Rendering: what we learned

1. **The sea is flat.** The shader draws a (curved) smooth surface and fakes waves by tilting the light on it.
   There are no raised waves, so a boat that rides the modeled swell sinks into the water and then hovers
   above it. `HEAVE_K = 0.1` in `scene.js` holds her near the surface. Do not raise it without giving the
   sea real height.
2. **The view is a telescope.** `framingTan` narrows the view until the vessel fills a set share of the screen,
   so size on screen says little about distance. Typical width of view at the starting zoom (0.5x):
   about 24° at 0.5 nm, 12° at 1 nm, 4.6° at 2.5 nm, 2.2° at 5 nm. For comparison, 7x50 binoculars show about 7°.
   Starting at 1x made a boat 2.5 nm off feel close.
3. **Zooming out merges lights.** At 0.5x, about 7% of vessels had two lights less than 8 pixels apart (1280 px window).
   The honest fix is a fixed view plus a "can't tell yet" answer.
4. **Reflections need roughness as well as dimming.** A single tidy streak at 50% sea looked like a calm. Now wave slope spreads
   the path (`wv` in `sea.js`), speckle breaks it up (`speck`), and `glint` and `seaGlintDamp` in `scene.js` dim it.
5. **Waves run slow on purpose.** Physically correct speed looks frantic through a narrow view. `waveSpeed` in
   `sea.js` runs at 0.45 of real speed in a calm, 0.38 at moderate and 0.28 in heavy seas.
6. **Vessels used to creep closer** when a round was left running. They now stop closing at 700 m.
7. **Lights are drawn at a fixed size** (a 44 px glow), scaled a little by brightness. Range and fog change brightness only.
   In fog a second, wider glow is added.
8. **After an answer the moon brightens and the boat sits higher.** That is intentional. David likes it.

### Open rendering questions

- **Can every round be answered?** Not guaranteed. In haze or fog a light can be too faint to see. One Dec 18 round at 8.4 nm
  in clear air showed no lights at all. Idea: work out the brightness of the weakest light the answer needs, and limit
  distance so that it stays visible.
- **Reflections may now be too weak at 50% sea.** In the contact sheet at 1.5 nm they are plain in a calm and nearly
  gone at moderate. A real moderate sea may show a wide, broken path instead. Compare with photos first.
- **Do the slower waves feel right** in heavy seas? Only a person watching can say.
- **Moving the sea slider makes the waves jump once,** because the speed change shifts every wave's position.
- **Phones and iPads** have only been checked for layout, never on a real device for looks or speed.

## Decisions, and why

| Decision | Why |
| --- | --- |
| Rounds of 10 vessels; accuracy counts every question in the round | Accuracy compares fairly between rounds; points depend on distance and settings |
| Points = base (100 identify, 50 others) x (1 + nm, capped at 6) | The cap stops one far ship swamping a session |
| Difficulty bonus for fog, haze, moon and sea: later | Needed before any leaderboard, not before launch |
| Answers in one column, 1 to 4 from the top | The two-column order was confusing |
| Starts at moon 15%, sea 50% | Dark but playable. A returning player's saved settings win |
| +/- zoom stays | Some screens and eyes need it to split two close lights |
| "Far", not "Horizon" | Pairs with "Near", and stays true in fog |
| Ko-fi for tips | No platform fee on tips when we compared it |
| Google Form for feedback | Most sailors have no GitHub account; the form points to Issues for those who do |
| GoatCounter for analytics | Free, no cookies. Ad blockers hide some visitors |
| Analytics sent one at a time, 1.2 s apart | Five at once hit GoatCounter's rate limit |
| Copyright notice, no open-source license | David's choice |
| No round codes for bug reports yet | Screenshots have been enough. Revisit with the daily challenge, which needs repeatable randomness anyway |

## Known rough edges

- "Best streak" on the recap is the all-time best, though it sits next to that round's points.
- `ui.js` does too much. Move the recap, About and guide out when next working there. No rewrite.
- `navlights.zip` in the root is a leftover upload and can go.
- The rules site's links are case-sensitive: `#rule23`, but `#Rule25`.

## Tests

You need [Node.js](https://nodejs.org). From the repo folder:

    cd tests
    npm install
    npx playwright install chromium
    npm test          # a few seconds
    npm run shots     # rendering grid: open tests/shots/index.html

`npm test` plays full rounds, checks scoring and distances, and simulates 20 minutes left running.
`npm run shots` draws one vessel under 36 mixes of fog, moon and sea. Run it before and after a rendering change
and compare. Options: `--nm 4 --beta 50 --zoom 1 --out before`.

The tests block GoatCounter, so they never affect the real visitor counts. They use software graphics in desktop
Chromium, so they cannot tell you whether motion feels right, how fast it runs on a phone, or how it behaves in Safari.

## Next

1. Rendering review, starting with visibility in haze, fog and darkness.
2. Read through and tidy the code once.
3. Reddit clip, after friends and family have tried it.
4. After launch: daily challenge, then perhaps a leaderboard.

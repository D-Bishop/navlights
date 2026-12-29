# Night Watch: the log

For whoever takes the next watch, human or AI. `README.md` says what the game does. This says why
it is the way it is, what has already been tried, and what is still open. Last updated Dec 29, 2026 (v2.12.4).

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
4. **A reflection in a chop is many small mirrors, not one dim mirror.** Up to v2.6.3 we blurred and dimmed the path as the sea
   built, and at 50% it vanished. Now the roughness is split up among separate wavelets (`wavelet` in `sea.js`), each about
   0.45 m wide and flashing when it leans the right way, so the path is a wide column of dashes. `split` sets how much goes to
   the wavelets, and `seaGlint` in `scene.js` sets overall strength (up from calm to moderate, because the same light is spread
   over more water). A calm still gives a tidy streak; a heavy sea gives a wide, faint scatter.
5. **Waves run slow on purpose.** Physically correct speed looks frantic through a narrow view. `waveSpeed` in
   `sea.js` runs at 0.45 of real speed in a calm, 0.38 at moderate and 0.28 in heavy seas.
6. **Vessels used to creep closer** when a round was left running. They now stop closing at 700 m.
7. **Lights are drawn at a fixed size** (a 44 px glow), scaled a little by brightness. Range and fog change brightness only.
   Faint lights are lifted slightly when drawn (brightness to the power 0.8); bright ones are unchanged.
   In fog a second, wider glow is added. Its bright middle once filled the gap between close lights, so red over red read as
   one light and a pilot's white washed out the red below. Since v2.7.2 a light with a neighbor within 12 px loses that middle
   (fully restored by 30 px, `elbowRoom` in `scene.js`) and its own point gets brighter to make up for it. Real fog would blur
   them together; being answerable wins here.
8. **A new boat waits just offstage.** Up to v2.7.2 she was placed 17° or more away, often many screen-widths through a narrow
   view, and stayed dark for 1.3 s, so the question came up well before she did. Now `show` in `scene.js` puts her just past the
   edge of the view, already lit. `PAN_W` sets how brisk the pan is: 5 (v2.7.3) felt too fast to David, so it is 3. Going from a near boat to a far one takes longest,
   because the view has to narrow as well as turn.
9. **After an answer the moon brightens and the boat sits higher.** That is intentional. David likes it.
10. **Red light plus green light makes white.** Head-on, a tricolor's red and green sit under a pixel apart, so they added up to
   a near-white dot that David took for her sternlight. `splitPairs` in `scene.js` now draws a red and green pair at least
   `PAIR_GAP` (3 px) apart, each on its own side, so she reads as one lantern with a green edge and a red edge. This is a cheat: at that
   range the eye may well blur a real lantern's two colors, or see them swap as she yaws. 6 px came first and looked exaggerated to
   David; at 2 px the middle is still white. Only the tricolor needs it, apart from the small powerboat's bow lantern far off on a phone.
   The reflection is left alone, so a head-on tricolor's is still a blend of both colors.

### Open rendering questions

- **Can every round be answered?** Closer, not proven. Since v2.7 no vessel is placed so far off that a light she shows you
  falls below `READABLE` (0.19, in `vessels.js`), the point where red, green and white start to look alike. A test checks this for
  every fog and distance setting. Still possible: swell hides a low light for a while in Far, and two lights can merge
  (point 3 above). Claude picked 0.19 from screenshots; a dim or sunlit screen may need more.
- **Do the new reflections look right in motion?** They were judged from still frames. David's four reference pictures agree on the
  broken, colored dashes, but three are close-up boats with their sidelights the wrong way round (mirrored or fake), so use them
  for texture only. The most believable, a ship far off at dusk, shows no reflection at all, which supports keeping distant ones faint.
- **Do the slower waves feel right** in heavy seas? Only a person watching can say.
- **Moving the sea slider makes the waves jump once,** because the speed change shifts every wave's position.
- **Phones and iPads** have only been checked for layout, never on a real device for looks or speed.

## Decisions, and why

| Decision | Why |
| --- | --- |
| Rounds of 10 vessels; accuracy counts every question in the round | Accuracy compares fairly between rounds; points depend on distance and settings |
| Points = base (100 identify, 50 others) x (1 + nm, capped at 6) | The cap stops one far ship swamping a session |
| Haze pays x 1.25 (`FOG_MULT` in `ui.js`) | Haze brings vessels closer, so on Mixed and Far it paid 13 to 17% less than clear air for a harder round. 1.25 beats clear air at every distance; a test checks. It also raises Hard, which uses haze |
| Difficulty bonus for fog, moon and sea: later | Needed before any leaderboard, not before launch. Fog is the big one: on Mixed it pays about a third of what clear air does |
| At 80% or more, the recap suggests the next level | David chose a suggestion over moving players up by default: one lucky round shouldn't change the settings. The offer replaces Play another round. Focus is not on either button, so a second Enter after See results can't choose. After a no it stays quiet for three rounds (Claude's number). A round that switched vessels, traffic, fog or distance partway gets no offer |
| My mix steps up one setting at a time: vessels, distance, then haze | One change, so a player can tell what beat them. Learn what is out there before it gets harder to see. The order is in `nextStep` in `ui.js`. It never suggests Fog, which brings vessels in close |
| Answers in one column, 1 to 4 from the top | The two-column order was confusing |
| No question count on the card | "Question 1 of 1" meant she wasn't making way, so it gave away boats at anchor before you looked |
| Distance and points hold still for each vessel | A ticking distance showed she was moving, and which way. A real radar would show that, but this quiz is about lights |
| New visitors start on Easy | Common boats, close, clear, half moon. Up to v2.8 they started at Mixed distance, moon 15%, sea 50%. A returning player's saved settings win |
| New visitors start on International rules | David's choice, Dec 28. A returning player's saved rules win. Easy plays the same under both; they differ in pushing ahead (Medium up), and constrained by draft and law enforcement (Hard) |
| Clear, Haze and Fog; no Thick | One less thing to choose. Fog went from 2.5 km to 1.5 km visibility to make up for it. Vessels are placed at 85% of the visibility, so thicker fog brings her closer but her lights look equally dim |
| In Fog, Distance reads "Set by the fog" | Near, Mixed and Far all put her at 85% of the visibility, so the buttons did nothing and David kept being caught out. The labels stay short (David). |
| Easy, Medium and Hard on top, separate controls in a drawer | Newcomers face one choice; David keeps every control. Any change becomes "My mix", which is remembered. `PRESETS` in `ui.js` holds the values; the moon and sea numbers are first guesses |
| Hard is Far with Haze, not Fog | Fog brings vessels in close, so "far and foggy" can't happen. Hard also uses an even mix, because realistic traffic deals a rare vessel only about 1 time in 60 |
| A settings change replaces an unfinished vessel | It used to count as a new one, so trying settings used up the round |
| Next sits below the scrolling part of the card | It used to scroll away with the text, so in short windows and on phones it was out of sight after nearly every answer. Only `.card-body` scrolls now |
| Tighter card under 480 px tall, still one column | All four answers fit on a phone on its side. Two columns would fit more easily but the order confused people. The About link gives way first; it is in the settings panel too |
| No zoom buttons; the wheel and the + and - keys still zoom | David found the buttons did so little that they seemed disconnected: each press spread the lights 30%, but the dots never grow. The cost: a touch screen has no zoom to split two close lights. A one-button binoculars view, with a real-world penalty, is on the to-do sheet for later |
| "Far", not "Horizon" | Pairs with "Near", and stays true in fog |
| A welcome panel, shown once | New visitors used to land on their first vessel with nothing to explain the game (David). It waits for Start, and the settings pointer waits for it. Anyone with a saved score or settings never sees it; `?welcome=1` shows it again |
| Handbook PDF linked from the light guide and About; rule labels still go to the web page | David prefers the PDF: it reads like a book and its pictures are inline. Sending each rule to its own PDF page is for later. The link asks for page 41, where Rule 20 starts (International; Inland faces it on 42), but some phone browsers open a PDF at its cover, so the text also names Rules 20 to 31. The date is in the file name, so the link may break when the Coast Guard issues a new edition |
| Ko-fi for tips | No platform fee on tips when we compared it |
| Link preview is a picture with no words | David picked it over one with "What is she?" on it and one of the game screen. Words shrink too small to read in some apps, and Apple advises against them. `link-preview.png` is a real frame from the game (restricted in her ability to maneuver, seen from 30°, 1,100 m off, moon 40%). Apps keep old previews for a while, so give a new picture a new file name |
| Google Form for feedback | Most sailors have no GitHub account; the form points to Issues for those who do |
| GoatCounter for analytics | Free, no cookies. Ad blockers hide some visitors |
| Analytics sent one at a time, 1.2 s apart | Five at once hit GoatCounter's rate limit |
| Copyright notice, no open-source license | David's choice |
| A tug never hides her tow's lights | Real tugs do, but only at angles no round shows: for our 9 m tug and 14 m barge, about 1° to 2.5° off the bow on the long tow and 2° to 6° on the short one. Rounds are dead ahead, where the barge's sidelights show outside the tug, or at least 16° off. Revisit if a round ever uses those angles, or if a barge gets as narrow as her tug |
| A towed barge's sidelights are dimmer than her tug's | A teaching choice more than physics. The game took Rule 22's minimum ranges as actual brightness, so the 60 m barge (3 miles) outshone her 25 m tug (2 miles) at long range, and David took both pairs for the tug's. The tug now carries 3-mile sidelights, which is legal because the ranges are minimums. The barge's are also cut to 70% (`TOW_DIM` in `vessels.js`): she is only about 270 m behind, so distance and haze alone would barely dim her. Spray and the tug's wake are the excuse. Her sternlight is unchanged |
| No round codes for bug reports yet | Screenshots have been enough. Revisit with the daily challenge, which needs repeatable randomness anyway |

## Known rough edges

- A phone on its side leaves only a thin strip of sea between the top bar and the card. Upright is better. Putting the card beside the sea would fix it.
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
`npm run shots` draws one vessel under 27 mixes of fog, moon and sea. Run it before and after a rendering change
and compare. Options: `--nm 4 --beta 50 --zoom 1 --out before`.

The tests block GoatCounter, so they never affect the real visitor counts. They use software graphics in desktop
Chromium, so they cannot tell you whether motion feels right, how fast it runs on a phone, or how it behaves in Safari.

## Next

1. Rendering review: try v2.7's reflections and visibility on a real screen, then compare with photos.
2. Read through and tidy the code once.
3. Reddit clip, after friends and family have tried it.
4. After launch: daily challenge, then perhaps a leaderboard.

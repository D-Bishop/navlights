# Night Watch — navigation lights trainer

A vessel bobs on a dark sea, far off, seen through binoculars. Name what she is from her
lights, then say which way she's heading. Light configurations follow the U.S. Coast Guard
Navigation Rules (International / COLREGS and Inland Rules).

## Run it

Either:
- **▶ [Play it now](https://d-bishop.github.io/navlights/)**
- **Double-click `index.html`** — it runs straight from the file, no install.

## Playing

| Key | Action |
| --- | --- |
| `1`–`4` | Answer |
| `Enter` / `Space` / `→` | Next question / next vessel |
| `+` / `−` or scroll | Zoom |
| `G` | Light guide |

The **International · Easy** chip (top right) switches between International and Inland rules, sets the
difficulty, and resets your score. Score and settings are saved in your browser.

**Difficulty:** *Easy*, *Medium* and *Hard* set everything at once, and a line underneath says what
you get. *Fine-tune* opens the separate controls: the deck (Basics → + Working vessels → Everything),
how common each vessel is, fog, distance, moonlight and sea state (glassy calm → heavy; controls the
waves and how much everything bobs). Change any of them and the result is kept as *My mix*.

**Distance:** *Near* keeps vessels within ~1.2 nm. *Far* puts them hull-down past your
horizon (eye 3 m up, horizon ≈ 3.6 nm): the earth's curve hides the hull and the swell
swallows the lowest lights now and then — a sidelight may blink out while she rolls.
*Mixed* does that a little under half the time. In fog or haze, *Far* means the edge of
what you can see. She is never put so far off that you can't make out the color of a light she is showing you.

**Fog:** Clear, Haze (9 km), Fog (1.5 km). Lights dim and bloom, the
horizon and stars disappear, and vessels are kept close enough to see.

**Points:** each correct answer scores its base value (identify 100, heading 50,
follow-up 50) × (1 + range in nautical miles, capped at 6), and haze multiplies that by 1.25. A vessel 1.2 nm off in clear
air pays ×2.2. What the
question is worth is shown at the top of the quiz card.

Each vessel gets 1–3 questions:

1. **What is she?** Wrong answers are chosen so none of them could show the same lights
   from *any* angle — if a picture is truly ambiguous (a lone white light could be an
   anchored boat *or* a vessel seen from astern), the reveal says so.
2. **Which way is she heading?** (vessels making way) — read from her sidelights,
   sternlight, and range lights.
3. Sometimes a **follow-up** (e.g. may you pass between a tug and her tow?).

After the last question the moon comes out so you can see her silhouette, and you get the
rule number, the lights she carries (dimmed if hidden from your angle), and a top-down
diagram of her light arcs with your position.

## What's in the catalog

Power-driven (under 12 m, under 50 m, 50 m+), sailing (sidelights, tricolor, red-over-green),
at anchor, not under command, trawling, fishing (incl. gear >150 m), towing astern
(≤200 m and >200 m), pushing ahead (International and Inland variants, incl. the Inland
special flashing light), restricted in ability to maneuver, pilot vessels, aground,
constrained by draft (International only), dredging with an obstruction, mine clearance,
hovercraft, and law enforcement flashing blue (Inland).

Arcs: masthead 225°, sidelights 112.5° each (with the 1–3° cut-off past dead ahead),
sternlight and towing light 135°, all-round 360°.

## How it's built

Plain HTML/CSS/JS, no build step, no dependencies.

- `js/vessels.js` — the light catalog: positions in 3D, arcs, rules text, silhouettes.
- `js/quiz.js` — picks a vessel and viewing angle, checks for lookalikes, writes questions.
- `js/sea.js` — WebGL shader: night sky, stars, clouds, animated waves on a curved sea
  (real horizon dip), and glitter paths reflecting each light.
- `js/scene.js` — vessel motion on the swell, your own boat's motion, binocular framing,
  silhouettes, and light glows.
- `js/ui.js` — quiz card, settings, guide, recap, analytics, and the arc diagram.
- `NOTES.md` — design decisions, rendering lessons and open questions.
- `tests/` — browser checks and a rendering contact sheet (see `NOTES.md`).

*A study aid — always defer to the official Navigation Rules handbook.*

## Changes since v1-original

- Removed the tow-line follow-up question.
- Darker nights: sky/sea light floors scale with moonlight; hulls fade out at new moon.
- Reflections fade as the sea gets rougher.
- **Traffic** setting: *Realistic* weights vessels by how common they are; *Even mix* keeps the old balanced drill.
- Ranges are tied to each vessel's rated light ranges (Rule 22) instead of fixed distances; lights dim and shrink beyond them.
- Horizon rounds are more frequent in Mixed mode, and only used when her lights could plausibly be seen that far.

## v2.1

- Waves run at about half real speed, and the other vessel's bobbing is less exaggerated (none when hull-down), so boats stay near the horizon. Constants: `waveSpeed` in `sea.js`, `BOB_NEAR` / `BOB_FAR` in `scene.js`.
- Hulls are a touch darker at new moon.
- Version label at the bottom of the settings popover (and in the browser console).

## v2.3
- Small "About · Buy me a beer" link under the quiz card, in the settings popover and in the light-guide footer.
- New About panel: hobby-project note, Ko-fi button and an optional "Send feedback" button.
- The feedback button appears once a Google Form link is set in `NW.LINKS.feedback` (`js/main.js`).

## v2.4
- Version number now sits next to the name in the top bar.
- About panel: calmer beer button, more prominent feedback button.

## v2.5
- New-visitor defaults: moonlight 15%, sea 50%.
- Gear icon on the settings chip and a one-time pointer for first-time visitors (`?hint=1` shows it again).
- Correct answers show a bright "+N points" with the calculation dimmed in parentheses.
- Rule labels link to the matching rule on the USCG amalgamated rules page.
- Anonymous GoatCounter counts: visits, plus an event per answer (vessel, right or wrong, fog, distance band, sea and moon band, rules and deck).

## v2.5.1
- Analytics events are sent one at a time (about 1.2 s apart) to stay under GoatCounter's rate limit; added a favicon.

## v2.6
- Rounds of 10 vessels end with a recap: accuracy over that round, points, comparison with your recent average, a small bar history, and the vessels you missed (each rule links to the USCG page).
- "Vessel N of 10" counter; the last Next button reads "See results".

## v2.6.1
- Start with a wider view (zoom 0.5x); +/- now range 0.35x to 3x.
- Question card shows "2.60 nm · worth 360 points" instead of the multiplier.
- Horizon distance button renamed Far; Far in fog or haze puts her at the edge of visibility.

## v2.6.2
- "Enjoying it? Buy me a beer" now links straight to Ko-fi, in the accent colour with an underline so it reads as a link; About is a separate small link.

## v2.6.3
- The recap no longer leaves a blank gap where the chart goes after your first round.
- Added `NOTES.md` and a `tests/` folder; corrected out-of-date lines in this file.

## v2.7
- Reflections in a moderate sea are now a wide column of broken flashes; before, they had all but vanished. A calm still gives a tidy streak, and a heavy sea a faint scatter.
- Vessels are kept close enough that every light they show you is bright enough to tell its color, in clear air, haze and fog. Some Far and hazy rounds are nearer than before, so they are worth fewer points.
- Faint lights are drawn slightly brighter.

## v2.7.1
- The question card no longer says "Question 1 of 2". A vessel at anchor has only one question, so "1 of 1" gave her away.
- The distance and points on the card hold still for each vessel. The distance used to tick only if she was moving, which gave away stopped boats.

## v2.7.2
- Close-together lights stay separate in haze and fog: red over red reads as two lights, and a pilot boat's white no longer washes out the red below it.

## v2.7.3
- A new boat comes into view in about a third of a second instead of more than two. She now starts just out of sight and the view makes a short pan to her, rather than swinging round from far off.

## v2.7.4
- Three fog settings instead of four: Clear, Haze and Fog. Thick is gone, and Fog is a little heavier (1.5 km visibility, was 2.5 km), so vessels in Fog are about 0.7 nm off. Anyone who had Thick saved gets Fog.

## v2.8
- The settings panel shows roughly how far off vessels will be, beside Distance. It changes with the fog.
- Fog now sits above Distance in the panel, because it comes first: thicker air brings vessels closer.
- In Fog the Distance buttons give way to "Set by the fog", because Near, Mixed and Far all came out the same there. Your choice comes back when the fog lifts.

## v2.8.1
- The pan to a new boat is gentler: she shows in about half a second and settles in about one. v2.7.3 had made it a little too quick.

## v2.9
- Difficulty: Easy, Medium and Hard set the vessels, traffic, fog, distance, moon and sea together. A line underneath says what each one gives you.
- The separate controls are all still there, in a Fine-tune drawer. Changing one makes it "My mix", which is remembered while you try the others.
- New visitors start on Easy. Anyone with saved settings keeps them, as My mix, with the drawer open.
- Changing a setting no longer uses up one of the round's 10 vessels.

## v2.9.1
- The Next button stays in view after every answer. In short windows and on phones it used to slip below the visible part of the card.
- On a phone held sideways, all four answers fit on screen.

## v2.9.2
- The + and − zoom buttons are gone from the screen. Scrolling and the `+` / `−` keys still zoom.

## v2.9.3
- The light guide and the About panel link to the Coast Guard's Navigation Rules Handbook (PDF), which keeps its pictures beside the text. The rule labels still go to the web version.

## v2.10
- First-time visitors get a short welcome: what the game is, with links to the light guide and the handbook. It shows once. Add `?welcome=1` to the address to see it again.

## v2.11
- Get 80% or more on a round and the results offer the next step: Easy to Medium, Medium to Hard. On My mix, one of your own settings gets harder instead: vessels first, then distance, then haze. Nothing changes unless you choose it, and after a no it waits three rounds before asking again.
- Haze pays 1.25 times the points. It brings vessels closer, so it used to pay less than clear air for a harder round. Hard is hazy, so it pays more too.

## v2.12
- Sharing the link now shows a picture from the game, a title and a short description, in apps that support link previews.

## v2.12.1
- New players start with the International rules instead of Inland. If you've played before, your choice is kept.

## v2.12.2
- A tricolor lantern seen head-on now shows her red and green side by side. They used to blend into one white light, just like her sternlight.

## v2.12.3
- The feedback for a vessel towing astern now explains why you can see two pairs of sidelights from dead ahead: one is the tug's, the other the barge's.

## v2.12.4
- A towed barge's sidelights are now dimmer than her tug's, so they look like they belong to a vessel farther off.

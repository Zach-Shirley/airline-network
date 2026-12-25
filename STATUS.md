# Airline Network: status

23 December 2026. Complete first version, live at https://zach-shirley.github.io/airline-network/

**Open it:** `npm start` in this folder, then http://127.0.0.1:5395/

## Checked
- Routing matches a brute-force shortest path on 12 random networks. No traveller or fare is lost while routes are built and removed. Everyone with a way there arrives.
- Speed on the laptop's built-in Intel graphics, 1920x1080, 4x speed: 500 airports, 878 routes, 5,268 planes, 39,000 travellers. Middle frame 14 ms (about 70 a second), with the PC fully loaded by other work. Some frames reached 50 ms then; a quiet PC wasn't available to compare.
- Simulated players (career, minutes survived): careless 12-23, slow and calm 17-25, steady 21 to 30+, quick styles past 40.
- All six scenarios can be won by simulated players at silver or better.
- Real page: mouse, touch-size layout, keyboard only, undo, save, reload, file, damaged save, losing, winning. Sound on for 35 s with the browser muted, no errors.

## Not checked
- A real phone, Safari or Firefox, the sound by ear, a person playing for an hour.
- Test browsers crashed four times early on while the PC was short of memory, once before the page had loaded. Not seen since. Cause taken to be memory, not proven.

## Added after the first release (live since 23 December 2026)
- **Know-how:** Career and Rush goals, contracts and scenario medals earn points for eight lasting upgrades. Scenarios and Relaxed never use them. Owning everything helps but doesn't make anyone unbeatable: 5 of 12 simulated careers still ended before 30 minutes.
- **Contracts** from 20 joined airports: refuse, take, or take double. A failed one costs money and its crowd goes home.
- **Hub closures** from 60 joined airports, after a 30 second warning. Simulated players who ignore the warning start losing stars at about 160 airports. Those who prepare don't. Careless and slow players never grow big enough to see one.
- Tried and dropped: a December rush. It made strong airlines richer and finished weak ones sooner.
- Checked: 16 rules tests, `tools/late.mjs` at desktop and phone size, `tools/paths.mjs`. Speed at 500 airports with a hub shut: middle frame 14 ms for the whole world and while panning, 21 ms in Europe with the Network panel open (14 before). Slowest 5% took 34 to 62 ms. One run on a shared PC, so the slower panel view may be load or the change; not settled.

## Changed after Zach first played (live since 24 December 2026, `ef669a1`)
- He found mid-size and big countries near impossible early on, and the US start could not be paid for at all. Germany with one hub went well.
- **Pace:** 20 s pause after an airport opens before the next is announced (shorter with more countries; scenarios keep their old pace). Every start now opens a pair whose route leaves money over.
- **Money:** long trips pay more, levelling off at 3,000 km. Without that limit, late income was about five times the old; now it is roughly double.
- **Planes:** nearly empty ones wait 20 s, not 8. Empty ones stay put unless someone at the other end has no plane.
- **Terminals:** each level adds 65% room, not 45%, at the same price.
- **Screens:** final destinations at each airport, Shortcuts list, money panel, three save slots. Saves from the first release move into slots by themselves.
- Checked: 24 rules tests, `tools/slots.mjs` and `tools/late.mjs` at both sizes, `tools/paths.mjs`. In 108 simulated 12-minute starts over 12 countries, 5 were lost, all by careless players. Careless and slow careers still end at 16 to 21 minutes. Not checked: frame rate in the browser after this change (rules and lists were timed at 500 airports and are quick).

## Fixed 25 December 2026 (published 2026-12-25)
- Clicking into another window pauses. The click, tap or key that comes back only resumes. `tools/away.mjs [phone]` checks it with a made-up blur event, not a real window switch.

## Rough or next
- **Open: cash was once "not a number"** (`$NaNB`) in a tester's Japan career with one route, reloaded, then stepped fast to the end. Both cash and the rate per minute broke, so a fare or flight cost did. Cause not found: every distance and price in the data is valid, and 428 replays in Chromium (16 of them in a fresh engine) and 16 in Node were clean. A guard in `src/sim.js` (`mend`) now replaces a bad sum and logs "a sum broke" with details, also kept in the save as `broken`. If that error ever shows, start there.
- Adding direct routes now grows an airline a little faster than one hub per country (six simulated careers), but a hub is still a safe way to play.
- Hub closures cost a leading player a star now and then, but star loss alone rarely ends a big career.
- Some simulated careers fall apart within a minute in the middle game (Japan is the usual one).

## Needs a person
- Is the new pace right, or too easy now?
- Do hub closures and contracts feel tense or annoying?
- Are the colours and map to his taste?

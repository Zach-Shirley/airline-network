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

## Added after the first release (local, waiting for Foundry to publish)
- **Know-how:** Career and Rush goals, contracts and scenario medals earn points for eight lasting upgrades. Scenarios and Relaxed never use them. Owning everything helps but doesn't make anyone unbeatable: 5 of 12 simulated careers still ended before 30 minutes.
- **Contracts** from 20 joined airports: refuse, take, or take double. A failed one costs money and its crowd goes home.
- **Hub closures** from 60 joined airports, after a 30 second warning. Simulated players who ignore the warning start losing stars at about 160 airports. Those who prepare don't. Careless and slow players never grow big enough to see one.
- Tried and dropped: a December rush. It made strong airlines richer and finished weak ones sooner.
- Checked: 16 rules tests, `tools/late.mjs` at desktop and phone size, `tools/paths.mjs`. Speed at 500 airports with a hub shut: middle frame 14 ms for the whole world and while panning, 21 ms in Europe with the Network panel open (14 before). Slowest 5% took 34 to 62 ms. One run on a shared PC, so the slower panel view may be load or the change; not settled.

## Rough or next
- Hub closures cost a leading player a star now and then, but star loss alone rarely ends a big career.
- Some simulated careers fall apart within a minute in the middle game (Japan is the usual one).

## Needs a person
- Is the first ten minutes fun, and is the pressure right?
- Do hub closures and contracts feel tense or annoying?
- Are the colours and map to his taste?

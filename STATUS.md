# Airline Network: status

23 December 2026. Complete first version, local only, waiting for Foundry's check and Zach's play.

**Open it:** `npm start` in this folder, then http://127.0.0.1:5395/

**The game Zach meant** is almost certainly Fly Corp: same transfers, limits and country buying. Its reviews complain about broken saves; nothing found confirms slowness as it grows. Ours shares the kind of play, not its name, look, maps or numbers.

## Checked
- Routing matches a brute-force shortest path on 12 random networks. No traveller or fare is lost while routes are built and removed. Everyone with a way there arrives.
- Speed on the laptop's built-in Intel graphics, 1920x1080, 4x speed: 500 airports, 878 routes, 5,268 planes, 39,000 travellers. Middle frame 14 ms (about 70 a second), with the PC fully loaded by other work. Some frames reached 50 ms then; a quiet PC wasn't available to compare.
- Simulated players (career, minutes survived): careless 12-23, slow and calm 17-25, steady 21 to 30+, quick styles past 40.
- All six scenarios can be won by simulated players at silver or better.
- Real page: mouse, touch-size layout, keyboard only, undo, save, reload, file, damaged save, losing, winning. Sound on for 35 s with the browser muted, no errors.

## Not checked
- A real phone, Safari or Firefox, the sound by ear, a person playing for an hour.
- Test browsers crashed four times early on while the PC was short of memory, once before the page had loaded. Not seen since. Cause taken to be memory, not proven.

## Rough or next
- Once a player is well ahead late in a career, danger is low. Quick simulated players rarely lose a star.
- One giant hub works well for the first 12 minutes or so; whether hubs against direct routes feels like a real choice needs a person.
- No upgrades that carry over between games yet.

## Needs Zach
- Is the first ten minutes fun, and is the pressure right?
- Are the colours and map to his taste?

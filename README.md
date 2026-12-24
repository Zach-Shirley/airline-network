# Airline Network

Join real airports with routes and keep everyone moving as your airline grows from two cities to the whole world.

Everyone who turns up at an airport wants to go somewhere. They find their own way through your network and change planes when they must. Terminals only hold so many people: if one stays overcrowded for about a minute it closes for a while and you lose one of five stars. New airports keep opening in the countries you own, and you can buy any country, near or far.

**Play it now:** https://zach-shirley.github.io/airline-network/

![A worldwide airline at 500 airports](picture.png)

*Staged at full size for a speed test, with extra cash.*

**Status:** first complete version, built 23 December 2026. Tested with scripts and simulated players at desktop and phone sizes. Not yet tested on a real phone, in Safari or Firefox, or by a person playing for long.

## Run it yourself

```
npm start
```

Then open http://127.0.0.1:5395/. There is no build step and nothing to install to play.

- Drag from one airport to another to open a route, or press **Connect** and pick two.
- Drag the sea or land to move, wheel or pinch to zoom, click anything for details.
- Click an airport to see where its people want to end up. **Network, Shortcuts** lists busy pairs of cities with no direct route. Click your cash to see where the money goes.
- **Network** lists what is packed and upgrades all of it with one press. **Head Office** has company-wide improvements, and managers who do routine work for you.
- Keys: Space pause, 1 to 3 speed, C connect, N network, M countries, H head office, G goals, F show everything, Esc close.
- Career, Relaxed (you can't lose), Rush, and six scenarios with medals. 18 career goals.
- Goals, contracts and medals earn know-how, which buys lasting upgrades for your next Career or Rush game.
- Big airlines get contract offers to take or leave, and their busiest hubs sometimes shut for repairs after a warning.
- Saves by itself every 20 seconds (every minute in very large games) and keeps the save before as a backup. Three save slots, in the browser. The menu can also download a backup file and load one.

## How it works

- `src/sim.js` holds every rule and no page code. People are grouped by destination, not simulated one by one. Each destination has a shortest-path table, refreshed a few at a time, that counts flight time, changes and queues. Travellers also accept slightly longer ways round a queue, but only if each flight brings them strictly nearer the end, so nobody goes in circles.
- `src/render.js` draws with WebGL 2. Land is redrawn only when the map moves, with a simpler coastline from far out.
- `src/goals.js` has goals, modes and scenarios. `src/skills.js` has know-how, the points and upgrades kept between games.
- Contracts start at 20 joined airports and hub closures at 60, both in `src/sim.js`. `node tools/shuts.mjs hub Japan` shows what each closure does to a simulated airline.
- `npm test` runs the rules tests. `sh tools/both.sh 2 40` plays simulated games in several styles, `node tools/goals.mjs` times the scenarios, `bash ../render-turn.sh airline node tools/big.mjs 500` measures speed at full size.
- `node tools/slots.mjs [phone]` checks save slots, using saves made by the first release (`tests/old-saves.json`), and the destination and money panels.
- Browser tools open Chrome through `tools/browser.mjs`: muted and at Idle priority. Run one at a time. The speed tools (`big`, `stages`, `idle`) need normal priority, so they only run during a `render-turn.sh` turn. Frame times from other tools mean nothing at Idle.

## Sources

- Map and city populations: [Natural Earth](https://www.naturalearthdata.com/), public domain. Borders follow its default view, which shows who controls an area in practice and is not a statement about any dispute.
- Airports: [OurAirports](https://ourairports.com/data/), public domain. The game has 1,275 airports, one per city. For Ukraine, where OurAirports lists no scheduled flights now, its main airports are used anyway.
- Font: B612, SIL Open Font License (`fonts/OFL.txt`). Triangles: [earcut](https://github.com/mapbox/earcut) by Mapbox, ISC license (`src/earcut-LICENSE.txt`).
- Airports are real. The airline, prices and passenger numbers are invented.

To rebuild the map data, put the four source files named in `tools/build-data.mjs` in `raw/` and run `npm run data`.

Built with AI help (Claude). All rights reserved; source is public to read.

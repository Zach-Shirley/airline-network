// Goals for open games, and the scenarios. Pure rules: tests and simulated players use them too.
export function biggest(g) { let best = null; for (const c of g.comps.values()) if (!best || c.list.length > best.list.length) best = c; return best?.list || []; }
export const linkedCountries = g => new Set(biggest(g).map(p => g.city[p].c)).size;
export const linkedAirports = g => { const l = biggest(g); return l.length > 1 ? l.length : 0; };
export const linkedRegions = g => new Set(biggest(g).map(p => g.world.countries[g.city[p].c].region)).size;
const pax = g => g.stat.delivered, income = g => Math.round(g.perMin.incomeRate - g.perMin.costRate);

export const GOALS = [
  { text: 'Open your first route', need: 1, now: g => g.routeCount, reward: 300 },
  { text: 'Join 5 airports in one network', need: 5, now: linkedAirports, reward: 500 },
  { text: 'Fly 300 people to where they want to go', need: 300, now: pax, reward: 800 },
  { text: 'Own a second country', need: 2, now: g => g.owned.length, reward: 1500 },
  { text: 'Join 2 countries in one network', need: 2, now: linkedCountries, reward: 2000 },
  { text: 'Earn $10,000 a minute after costs', need: 1e4, now: income, reward: 5000 },
  { text: 'Fly 5,000 people', need: 5000, now: pax, reward: 8000 },
  { text: 'Hire a manager at Head Office', need: 1, now: g => g.office.mTerm + g.office.mFleet + g.office.mPlan, reward: 10000 },
  { text: 'Join 40 airports in one network', need: 40, now: linkedAirports, reward: 20000 },
  { text: 'Reach 4 regions of the world', need: 4, now: linkedRegions, reward: 40000 },
  { text: 'Fly 50,000 people', need: 5e4, now: pax, reward: 80000 },
  { text: 'Join 10 countries in one network', need: 10, now: linkedCountries, reward: 150000 },
  { text: 'Join 100 airports in one network', need: 100, now: linkedAirports, reward: 300000 },
  { text: 'Fly 250,000 people', need: 25e4, now: pax, reward: 1e6 },
  { text: 'Reach 12 regions of the world', need: 12, now: linkedRegions, reward: 2e6 },
  { text: 'Join 200 airports in one network', need: 200, now: linkedAirports, reward: 5e6 },
  { text: 'Fly 1 million people', need: 1e6, now: pax, reward: 1e7 },
  { text: 'Join 400 airports in one network', need: 400, now: linkedAirports, reward: 0 },
];
export const MODES = {
  career: { name: 'Career', text: 'Five stars of trust. An overcrowded airport costs one.', opts: { shuts: true, deals: true } },
  relaxed: { name: 'Relaxed', text: 'Slower growth, and you can’t lose.', opts: { growth: .5, demand: .85, cash: 2500, deals: true } },
  rush: { name: 'Rush', text: 'Half as many people again, from the first minute.', opts: { demand: 1.5, growth: 1.25, cash: 2500, shuts: true, deals: true } },
};
// gold and silver are minutes of game time
export const SCENARIOS = [
  { id: 'two', name: 'Two Islands', starts: ['Japan', 'United Kingdom'], text: 'Japan and the United Kingdom are both yours, half a world apart. Join them and fly 5,000 people.', opts: { cash: 3500 }, gold: 10, silver: 13, goals: [['Countries joined', 2, linkedCountries], ['People flown', 5000, pax]] },
  { id: 'hub', name: 'One Hub', starts: ['Germany'], text: 'Every route must touch your first airport. Fly 6,000 people before it chokes.', opts: { rule: 'hub', cash: 2000 }, gold: 13, silver: 16, goals: [['People flown', 6000, pax]] },
  { id: 'islands', name: 'Island Nation', starts: ['Indonesia'], text: 'One country, no others for sale. Join 20 airports and fly 10,000 people.', opts: { fixed: true, cash: 2000 }, gold: 15.5, silver: 20, goals: [['Airports joined', 20, linkedAirports], ['People flown', 10000, pax]] },
  { id: 'long', name: 'Long Haul', starts: ['Australia'], text: 'No route may be shorter than 500 km. Fly 8,000 people.', opts: { rule: 'long', cash: 6000, openEvery: 2 }, gold: 16, silver: 20, goals: [['People flown', 8000, pax]] },
  { id: 'africa', name: 'Across Africa', starts: ['Kenya'], text: 'Join 8 countries in one network.', opts: { cash: 2500 }, gold: 25, silver: 32, goals: [['Countries joined', 8, linkedCountries]] },
  { id: 'holiday', name: 'Holiday Rush', starts: ['Mexico'], text: 'Twice the usual crowds from day one. Fly 15,000 people.', opts: { demand: 2, cash: 4000 }, gold: 12.5, silver: 16, goals: [['People flown', 15000, pax]] },
];
export const medal = (sc, minutes) => minutes <= sc.gold ? 'gold' : minutes <= sc.silver ? 'silver' : 'bronze';
export const findCountry = (world, n) => world.countries.findIndex(c => c.name === n);
export function newGame(Game, world, mode, start, seed, perks) { // perks: lasting upgrades, for Career and Rush only
  const sc = SCENARIOS.find(s => s.id === mode), m = MODES[mode];
  const g = new Game(world, { mode: mode === 'relaxed' ? 'relaxed' : 'career', kind: mode, seed, ...(sc || m).opts, ...(perks && (mode === 'career' || mode === 'rush') ? { perks: { ...perks } } : {}), start: sc ? sc.starts.map(n => findCountry(world, n)) : start }); g.extra = { goal: 0, won: null }; return g;
}
// Call about once a second. Pays goal rewards; returns what just happened, if anything.
export function checkGoals(g) {
  const sc = SCENARIOS.find(s => s.id === g.opts.kind); if (sc) { if (!g.extra.won && !g.over && sc.goals.every(([, n, f]) => f(g) >= n)) { g.extra.won = g.time / 60; return { won: sc, medal: medal(sc, g.extra.won) }; } return null; }
  const goal = GOALS[g.extra.goal]; if (goal && goal.now(g) >= goal.need) { g.extra.goal++; g.cash += goal.reward; return { goal }; } return null;
}

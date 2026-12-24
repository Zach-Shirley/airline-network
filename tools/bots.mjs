// Simulated players. Each looks at the game every `every` seconds and can do only a few things per look, like a person.
export const STYLES = {
  hub: { every: 4, acts: 2, link: 'hub', deal: 1, text: 'one main hub per country, hubs joined' },
  direct: { every: 4, acts: 2, link: 'near', extra: .35, deal: 2, text: 'joins neighbours, then adds direct routes for busy pairs' },
  expander: { every: 4, acts: 2, link: 'hub', grab: 1.05, text: 'buys countries as soon as it can' },
  careful: { every: 4, acts: 2, link: 'smart', keep: 1500, text: 'keeps cash back, upgrades early' },
  slow: { every: 14, acts: 2, link: 'near', text: 'looks every 14 seconds' },
  novice: { every: 9, acts: 1, link: 'random', late: true, text: 'connects at random, reacts late' },
  calm: { every: 6, acts: 1, link: 'smart', bulk: true, text: 'ten actions a minute' },
  person: { every: 4, acts: 1, deal: 1, prep: true, link: 'smart', bulk: true, text: 'fifteen actions a minute, never pausing to think' },
  managers: { every: 6, acts: 2, link: 'smart', office: true, text: 'buys managers early' },
};

export function makeBot(name, seed = 1) {
  const S = STYLES[name], hubs = {};
  let s = seed * 7919 + 13, next = 1, extraAt = 0;
  const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;

  const linkFor = (g, u) => {
    const joined = g.ports.filter(p => p !== u && g.adj[p].length);
    const pool = joined.length ? joined : g.ports.filter(p => p !== u);
    if (!pool.length) return -1;
    const near = l => l.reduce((b, p) => b < 0 || g.km(u, p) < g.km(u, b) ? p : b, -1);
    if (S.link === 'random') { const l = pool.slice().sort((a, b) => g.km(u, a) - g.km(u, b)).slice(0, 6); return l[Math.floor(rnd() * l.length)]; }
    if (S.link === 'near') return near(pool);
    if (S.link === 'smart') { const b = g.bestLink(u); return b >= 0 ? b : near(pool); }
    const c = g.city[u].c, h = hubs[c] ??= u;
    if (h !== u && g.adj[h].length) return h;
    const others = Object.values(hubs).filter(x => x !== u && g.adj[x].length);
    return others.length ? near(others) : near(pool);
  };

  return g => {
    if (g.time < next) return;
    next = g.time + S.every;
    let acts = S.acts;
    const keep = S.keep && g.time > 90 ? Math.min(S.keep, 200 + g.time) : 0;
    const did = ok => { if (ok) acts--; return ok; };
    if (g.deal && !g.deal.on) { if (S.deal && g.stars > 3 && g.ports.filter(p => g.crowd[p] > 10).length < 2) g.accept(S.deal); else g.refuse(); }
    if (S.prep && acts && g.shut && !g.shut.on && g.total[g.shut.city] * 2.2 > g.room(g.shut.city) * .4) did(g.buyRoom(g.shut.city)); // gets a hub ready during the warning
    // 1. new airports, then anything about to close
    for (const u of g.ports) { if (!acts) return; if (!g.adj[u].length) { const v = linkFor(g, u); if (v >= 0) did(g.addRoute(u, v)); } }
    const hot = g.ports.filter(p => g.total[p] > g.room(p) * (S.late ? 1 : .8) && g.adj[p].length).sort((a, b) => g.crowd[b] - g.crowd[a]);
    for (const u of hot) {
      if (!acts) return;
      const t = g.explain(u).list[0];
      if (t && t.n > 12 && g.pressure(t.r) > 1.2 && did(g.improve(t.r, keep))) continue;
      did(g.cash - g.roomCost(u) > keep && g.buyRoom(u));
    }
    // 2. packed routes; `bulk` uses the one-tap buttons a player has on the Network panel
    if (S.bulk && acts) { const T = g.ports.filter(p => g.total[p] > g.room(p) * .75 && g.adj[p].length), R = g.routes.filter(r => r && g.pressure(r) > 1.2).sort((a, b) => g.pressure(b) - g.pressure(a)); if (R.length > 3) { for (const r of R) g.improve(r); acts--; } else if (T.length > 3) { for (const p of T) g.buyRoom(p); acts--; } if (!acts) return; }
    const packed = g.routes.filter(r => r && g.pressure(r) > (S.late ? 2.5 : 1.5)).sort((a, b) => g.pressure(b) - g.pressure(a));
    for (const r of packed) { if (!acts) return; did(g.improve(r, keep)); }
    // 3. join separate networks
    if (acts && g.comps.size > 1) {
      const cs = [...g.comps.values()].sort((a, b) => b.list.length - a.list.length);
      let best = null;
      for (const a of cs[0].list) for (const b of cs[1].list) { const k = g.km(a, b); if (!best || k < best[2]) best = [a, b, k]; }
      if (cs[1].list.length > 1 && best && g.cash > g.routePrice(best[0], best[1]) * 1.3 + keep) did(g.addRoute(best[0], best[1]));
    }
    if (S.extra && acts && g.time > extraAt && g.cash > 2500) {
      extraAt = g.time + 25; let b = null;
      for (const u of g.ports) for (const d of g.ports) { const w = u !== d ? g.W[u * g.N + d] : 0; if (w > 5 && !g.routeBetween(u, d) && (!b || w > b[2])) b = [u, d, w]; }
      if (b) did(g.addRoute(b[0], b[1]));
    }
    if (S.office && acts) for (const m of ['mTerm', 'mFleet', 'mPlan']) if (!g.office[m] && did(g.buyOffice(m))) return;
    // 4. grow
    if (acts && (!g.upcoming || S.grab || g.cash > 15000)) {
      let best = -1, bs = Infinity;
      for (let c = 0; c < g.has.length; c++) if (!g.has[c] && g.byCountry[c].length > 1) {
        const d = Math.min(...g.owned.map(o => g.byCountry[o].length ? g.km(g.byCountry[o][0], g.byCountry[c][0]) : 9e9));
        const v = g.countryPrice(c) / g.byCountry[c].length + d * .35;
        if (v < bs) { bs = v; best = c; }
      }
      if (best >= 0 && g.cash > g.countryPrice(best) * (S.grab || 1.25) + g.ports.length * 25 + keep) did(g.buyCountry(best));
    }
    if (acts && g.cash > 12000) {
      const o = ['mTerm', 'mFleet', 'mPlan', 'fuel', 'fare', 'room', 'board', 'speed', 'calm'].filter(x => g.officeCost(x) < g.cash * .4);
      if (o.length) did(g.buyOffice(o[Math.floor(rnd() * Math.min(3, o.length))]));
    }
  };
}

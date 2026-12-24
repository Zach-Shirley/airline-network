// Map projection (Miller cylindrical, trimmed) and distances. Map space is x 0..1, y 0..1 (north = 0).
const R = Math.PI / 180;
const miller = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * lat * R));
const TOP = miller(83.6), BOT = miller(-60);
export const ASPECT = 2 * Math.PI / (TOP - BOT); // width / height of the whole map
export function project(lon, lat) { return [(lon + 180) / 360, (TOP - miller(lat)) / (TOP - BOT)]; }
export function haversine(la1, lo1, la2, lo2) {
  const a = Math.sin((la2 - la1) * R / 2) ** 2 + Math.cos(la1 * R) * Math.cos(la2 * R) * Math.sin((lo2 - lo1) * R / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}
// Curve between two places: halfway between a straight map line and the true great circle.
// Returns [x,y,...] in map space; x is continuous and may leave 0..1 when crossing the Pacific.
export function curve(la1, lo1, la2, lo2, n) {
  let dl = lo2 - lo1; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
  const v = (la, lo) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
  const A = v(la1, lo1), B = v(la2, lo2), w = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]))) || 1e-6;
  const [x1, y1] = project(lo1, la1), [, y2] = project(lo2, la2), x2 = x1 + dl / 360, out = new Float32Array((n + 1) * 2);
  let px = lo1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w);
    const X = A[0] * s1 + B[0] * s2, Y = A[1] * s1 + B[1] * s2, Z = A[2] * s1 + B[2] * s2;
    let lo = Math.atan2(Y, X) / R; const la = Math.atan2(Z, Math.hypot(X, Y)) / R;
    while (lo - px > 180) lo -= 360; while (lo - px < -180) lo += 360; px = lo;
    const g = project(lo, Math.min(80, la)), k = .5;
    out[i * 2] = (x1 + (x2 - x1) * t) * (1 - k) + (x1 + (lo - lo1) / 360) * k; out[i * 2 + 1] = (y1 + (y2 - y1) * t) * (1 - k) + g[1] * k;
  }
  out[n * 2] = x2; out[n * 2 + 1] = y2; return out;
}

// Unpacks the campsite's shapes (see js/scene-pack.js). Runs as a worker, so the page stays free to build shaders; the page
// imports it directly if workers are not available. No three.js in here, to keep it tiny.
//   buf    the unzipped stream: [low bytes][high bytes][8-bit values]
//   jobs   in the order they were written: { g: id, d: its description } or { i: instance set, d: ... }
// Returns [{ g|i, a: { name: [array, size] }, ix, m, c }]
export function unpack(buf, jobs){
  const w = new DataView(buf).getUint32(0, true), lo = new Uint8Array(buf, 4, w), hi = new Uint8Array(buf, 4 + w, w), by = new Uint8Array(buf, 4 + w*2); let a = 0, b = 0;
  const col = (out, step, at, n, [min, k], eight) => { let v = 0; if (eight){ for (let i = 0, j = at; i < n; i++, j += step){ v = (v + by[b++]) & 255; out[j] = min + v*k; } return; }
    for (let i = 0, j = at; i < n; i++, j += step){ const z = lo[a] | hi[a++] << 8; v = (v + (z & 1 ? -(z + 1)/2 : z/2)) & 65535; out[j] = min + v*k; } };
  const one = [0, 1], raw = new Uint16Array(65536);
  // the ground is a regular grid: only its heights are stored
  const grid = d => { const N = Math.sqrt(d.n) - 1, n = d.n, p = new Float32Array(n*3), uv = new Float32Array(n*2), ix = new (n > 65535 ? Uint32Array : Uint16Array)(N*N*6), s = 500/N; col(p, 3, 1, n, d.y);
    for (let y = 0, i = 0; y <= N; y++) for (let x = 0; x <= N; x++, i++){ p[i*3] = x*s - 250; p[i*3 + 2] = y*s - 250; uv[i*2] = x/N; uv[i*2 + 1] = 1 - y/N; }
    let k = 0; const nor = new Float32Array(n*3); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const A = x + (N + 1)*y, B = A + N + 1, C = B + 1, D = A + 1; ix[k++] = A; ix[k++] = B; ix[k++] = D; ix[k++] = B; ix[k++] = C; ix[k++] = D; }
    for (let i = 0; i < k; i += 3){ const A = ix[i]*3, B = ix[i + 1]*3, C = ix[i + 2]*3, x1 = p[C] - p[B], y1 = p[C + 1] - p[B + 1], z1 = p[C + 2] - p[B + 2], x2 = p[A] - p[B], y2 = p[A + 1] - p[B + 1], z2 = p[A + 2] - p[B + 2], X = y1*z2 - z1*y2, Y = z1*x2 - x1*z2, Z = x1*y2 - y1*x2; for (const q of [A, B, C]){ nor[q] += X; nor[q + 1] += Y; nor[q + 2] += Z; } }
    unit(nor); return { a: { position: [p, 3], normal: [nor, 3], uv: [uv, 2] }, ix }; };
  const unit = N => { for (let i = 0; i < N.length; i += 3){ const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } };
  const shape = d => { if (d.grid) return grid(d); const n = d.n, out = { a: {} };
    for (const k of Object.keys(d.a).sort()){ const c = d.a[k], s = c.length, cnt = d.each && k[0] === 'a' ? d.each : n, v = new Float32Array(cnt*s); c.forEach((r, j) => col(v, s, j, cnt, r, k === 'color' || k === 'aC')); out.a[k] = [v, s]; }
    if (d.nor){ const u = raw.length >= n ? raw : new Uint16Array(n), v = new Uint16Array(n), N = new Float32Array(n*3); col(u, 1, 0, n, one); col(v, 1, 0, n, one);
      for (let i = 0; i < n; i++){ let x = u[i]/1023 - 1, y = v[i]/1023 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0){ const t = x; x = (1 - Math.abs(y))*(t < 0 ? -1 : 1); y = (1 - Math.abs(t))*(y < 0 ? -1 : 1); } N[i*3] = x; N[i*3 + 1] = y; N[i*3 + 2] = z; } unit(N); out.a.normal = [N, 3]; }
    if (d.a.depth){ const p = out.a.position[0], uv = new Float32Array(n*2); for (let i = 0; i < n; i++){ uv[i*2] = (p[i*3] + 250)/500; uv[i*2 + 1] = .5 - p[i*3 + 2]/500; } out.a.uv = [uv, 2]; }
    if (d.each) return out; const ix = out.ix = new Uint16Array(d.i); let top = 0; for (let i = 0; i < d.i; i++){ const z = lo[a] | hi[a++] << 8; ix[i] = top - z; if (!z) top++; } return out; };
  // many copies of one shape: a matrix each, from place, turn and size
  const copies = d => { const n = d.n, P = new Float32Array(n*3), Q = new Float32Array(n*4), S = new Float32Array(n*3), m = new Float32Array(n*16), out = { m }; d.p.forEach((r, j) => col(P, 3, j, n, r)); d.q.forEach((r, j) => col(Q, 4, j, n, r)); d.s.forEach((r, j) => col(S, 3, j, n, r));
    for (let i = 0, o = 0; i < n; i++, o += 16){ let x = Q[i*4], y = Q[i*4 + 1], z = Q[i*4 + 2], q = Q[i*4 + 3]; const l = Math.hypot(x, y, z, q) || 1; x /= l; y /= l; z /= l; q /= l; const X = S[i*3], Y = S[i*3 + 1], Z = S[i*3 + 2];
      m[o] = (1 - 2*(y*y + z*z))*X; m[o + 1] = 2*(x*y + q*z)*X; m[o + 2] = 2*(x*z - q*y)*X; m[o + 4] = 2*(x*y - q*z)*Y; m[o + 5] = (1 - 2*(x*x + z*z))*Y; m[o + 6] = 2*(y*z + q*x)*Y; m[o + 8] = 2*(x*z + q*y)*Z; m[o + 9] = 2*(y*z - q*x)*Z; m[o + 10] = (1 - 2*(x*x + y*y))*Z; m[o + 12] = P[i*3]; m[o + 13] = P[i*3 + 1]; m[o + 14] = P[i*3 + 2]; m[o + 15] = 1; }
    if (d.c){ out.c = new Float32Array(n*3); d.c.forEach((r, j) => col(out.c, 3, j, n, r, true)); } return out; };
  return jobs.map(j => j.g === undefined ? { i: j.i, ...copies(j.d) } : { g: j.g, ...shape(j.d) });
}
export const gunzip = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')));
if (typeof WorkerGlobalScope !== 'undefined') onmessage = async e => { try { const out = unpack(await gunzip(e.data.zip).arrayBuffer(), e.data.jobs), move = []; for (const o of out){ if (o.a) for (const k in o.a) move.push(o.a[k][0].buffer); if (o.ix) move.push(o.ix.buffer); if (o.m) move.push(o.m.buffer); if (o.c) move.push(o.c.buffer); } postMessage({ out }, move); } catch(err){ postMessage({ error: String(err) }); } };

// The reading arc: a winding route, the same shape on screen (SVG) and on the share card (canvas).
// Deterministic per seed, so a reading always draws the same line.
export type Point = [number, number];

function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; };
}

/** A smooth path from bottom-left to top-right inside the box, sampled as a polyline. */
export function buildRoute(seed: number, w: number, h: number, pad: number, bends = 4): Point[] {
  const next = rng(seed + 7);
  const knots: Point[] = [];
  const n = bends + 2;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const y = h - pad - t * (h - pad * 2);
    const side = i % 2 === 0 ? -1 : 1;
    const swing = (w - pad * 2) * (0.24 + next() * 0.2);
    let x = w / 2 + side * swing * (i === 0 || i === n - 1 ? 0.55 : 1) + (next() - 0.5) * w * 0.06;
    x = Math.max(pad, Math.min(w - pad, x));
    knots.push([x, y + (i > 0 && i < n - 1 ? (next() - 0.5) * (h / n) * 0.35 : 0)]);
  }
  const line: Point[] = [];
  const at = (i: number) => knots[Math.max(0, Math.min(knots.length - 1, i))];
  for (let i = 0; i < knots.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < 24; s++) {
      const t = s / 24, t2 = t * t, t3 = t2 * t;
      line.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)) as Point);
    }
  }
  line.push(knots[knots.length - 1]);
  return line;
}

/** The point a fraction of the way along the line, by distance, with the outward normal there. */
export function along(line: Point[], fraction: number): { point: Point; normal: Point; index: number } {
  const lengths = [0];
  for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const target = Math.max(0, Math.min(1, fraction)) * lengths[lengths.length - 1];
  let i = 1;
  while (i < line.length - 1 && lengths[i] < target) i++;
  const span = lengths[i] - lengths[i - 1] || 1, f = (target - lengths[i - 1]) / span;
  const [ax, ay] = line[i - 1], [bx, by] = line[i];
  const len = Math.hypot(bx - ax, by - ay) || 1;
  return { point: [ax + (bx - ax) * f, ay + (by - ay) * f], normal: [-(by - ay) / len, (bx - ax) / len], index: i };
}

/** Evenly spaced stops along the route, leaving the two ends free. */
export const stopFractions = (count: number) => Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
export const toPath = (line: Point[]) => line.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

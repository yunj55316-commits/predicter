/** Pure maths shared by the server engine and the in-browser match simulator. */

export type Three = { H: number; D: number; A: number };

export function poisson(l: number, max = 10) {
  const out = [Math.exp(-l)];
  for (let k = 1; k <= max; k++) out.push((out[k - 1] * l) / k);
  return out;
}

/** Win / draw / loss chances from a current score and the goals still expected. */
export function resultFrom(lh: number, la: number, hg = 0, ag = 0): Three {
  const h = poisson(lh);
  const a = poisson(la);
  const p = { H: 0, D: 0, A: 0 };
  for (let i = 0; i < h.length; i++)
    for (let j = 0; j < a.length; j++) {
      const v = h[i] * a[j];
      if (hg + i > ag + j) p.H += v;
      else if (hg + i === ag + j) p.D += v;
      else p.A += v;
    }
  const z = p.H + p.D + p.A;
  return { H: p.H / z, D: p.D / z, A: p.A / z };
}

/** Finds the expected goals whose win/draw/loss split is closest to the target split. */
export function fitLambdas(target: Three, lh: number, la: number): [number, number] {
  let best: [number, number] = [lh, la];
  const err = (x: number, y: number) => {
    const r = resultFrom(x, y);
    return (r.H - target.H) ** 2 + (r.A - target.A) ** 2 + (r.D - target.D) ** 2 + 0.002 * (x + y - lh - la) ** 2;
  };
  let e = err(lh, la);
  for (const step of [0.4, 0.2, 0.1, 0.05, 0.02]) {
    for (let n = 0; n < 12; n++) {
      let moved = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) {
        const x = Math.max(0.1, best[0] + dx * step);
        const y = Math.max(0.1, best[1] + dy * step);
        const c = err(x, y);
        if (c < e) {
          e = c;
          best = [x, y];
          moved = true;
        }
      }
      if (!moved) break;
    }
  }
  return best;
}

/** Rescales the score matrix until it agrees with the final result and over/under chances. */
export function calibrate(matrix: number[][], p: Three, over: number): number[][] {
  const m = matrix.map((r) => [...r]);
  const scale = (test: (i: number, j: number) => boolean, target: number) => {
    let s = 0, total = 0;
    m.forEach((r, i) => r.forEach((v, j) => {
      total += v;
      if (test(i, j)) s += v;
    }));
    if (s <= 0 || s >= total) return;
    m.forEach((r, i) => r.forEach((v, j) => {
      r[j] = test(i, j) ? (v * target) / s : (v * (1 - target)) / (total - s);
    }));
  };
  for (let n = 0; n < 8; n++) {
    scale((i, j) => i + j > 2, over);
    // three-way scaling for the result
    const now = { H: 0, D: 0, A: 0 };
    m.forEach((r, i) => r.forEach((v, j) => (now[i > j ? "H" : i === j ? "D" : "A"] += v)));
    m.forEach((r, i) => r.forEach((v, j) => {
      const k = i > j ? "H" : i === j ? "D" : "A";
      r[j] = now[k] ? (v * p[k]) / now[k] : v;
    }));
  }
  return m;
}

export type Markets = {
  doubleChance: { label: string; p: number }[];
  goals: { line: number; over: number }[];
  scores: { score: string; p: number }[];
  extras: { label: string; p: number }[];
  halfTime: Three;
};

export function markets(matrix: number[][], lh: number, la: number, home: string, away: string): Markets {
  const sum = (test: (i: number, j: number) => boolean) =>
    matrix.reduce((s, r, i) => s + r.reduce((t, v, j) => t + (test(i, j) ? v : 0), 0), 0);
  const H = sum((i, j) => i > j);
  const D = sum((i, j) => i === j);
  const A = sum((i, j) => i < j);
  const nil = matrix[0][0];
  return {
    doubleChance: [
      { label: `${home} or draw`, p: H + D },
      { label: `${away} or draw`, p: A + D },
      { label: "No draw", p: H + A },
    ],
    goals: [0.5, 1.5, 2.5, 3.5, 4.5].map((line) => ({ line, over: sum((i, j) => i + j > line) })),
    scores: matrix
      .flatMap((r, i) => r.map((p, j) => ({ score: `${i}-${j}`, p })))
      .sort((a, b) => b.p - a.p)
      .slice(0, 8),
    extras: [
      { label: "Both teams score", p: sum((i, j) => i > 0 && j > 0) },
      { label: `${home} clean sheet`, p: sum((_, j) => j === 0) },
      { label: `${away} clean sheet`, p: sum((i) => i === 0) },
      { label: `${home} win to nil`, p: sum((i, j) => i > 0 && j === 0) },
      { label: `${away} win to nil`, p: sum((i, j) => j > 0 && i === 0) },
      { label: `${home} score first`, p: (lh / (lh + la)) * (1 - nil) },
      { label: `${away} score first`, p: (la / (lh + la)) * (1 - nil) },
      { label: `${home} win by 2+`, p: sum((i, j) => i - j > 1) },
      { label: `${away} win by 2+`, p: sum((i, j) => j - i > 1) },
    ],
    halfTime: resultFrom(lh * 0.45, la * 0.45),
  };
}

export type SimGoal = { minute: number; side: "H" | "A" };
export type SimMatch = { hg: number; ag: number; goals: SimGoal[] };

/** Draws one possible match from the score matrix. */
export function sampleMatch(matrix: number[][], rnd: () => number = Math.random): SimMatch {
  const total = matrix.reduce((s, r) => s + r.reduce((a, b) => a + b, 0), 0);
  let x = rnd() * total;
  let hg = 0, ag = 0;
  outer: for (let i = 0; i < matrix.length; i++)
    for (let j = 0; j < matrix[i].length; j++) {
      x -= matrix[i][j];
      if (x <= 0) {
        hg = i;
        ag = j;
        break outer;
      }
    }
  const goals: SimGoal[] = [
    ...Array.from({ length: hg }, () => "H" as const),
    ...Array.from({ length: ag }, () => "A" as const),
  ]
    .map((side) => ({ side, minute: 2 + Math.floor(rnd() * 88) }))
    .sort((a, b) => a.minute - b.minute);
  return { hg, ag, goals };
}

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Standing = { team: string; pts: number; gd: number; gf: number; played: number };
export type Projection = {
  team: string;
  now: number;
  played: number;
  expected: number;
  title: number;
  top4: number;
  bottom3: number;
  positions: number[];
};

/** Plays the rest of a season many times over. */
export function projectSeason(
  table: Standing[],
  remaining: { home: number; away: number; lh: number; la: number }[],
  runs = 4000,
): Projection[] {
  const rnd = seeded(20260801);
  const n = table.length;
  const cdfs = remaining.map((f) =>
    [f.lh, f.la].map((l) => {
      let c = 0;
      return poisson(l, 8).map((v) => (c += v));
    }),
  );
  const draw = (cdf: number[]) => {
    const u = rnd();
    let k = 0;
    while (k < cdf.length - 1 && u > cdf[k]) k++;
    return k;
  };
  const pos = table.map(() => new Array<number>(n).fill(0));
  const totals = new Array<number>(n).fill(0);
  const pts = new Float64Array(n), gd = new Float64Array(n), gf = new Float64Array(n);
  const order = table.map((_, i) => i);
  for (let r = 0; r < runs; r++) {
    table.forEach((t, i) => {
      pts[i] = t.pts;
      gd[i] = t.gd;
      gf[i] = t.gf;
    });
    remaining.forEach((f, k) => {
      const h = draw(cdfs[k][0]);
      const a = draw(cdfs[k][1]);
      pts[f.home] += h > a ? 3 : h === a ? 1 : 0;
      pts[f.away] += a > h ? 3 : h === a ? 1 : 0;
      gd[f.home] += h - a;
      gd[f.away] += a - h;
      gf[f.home] += h;
      gf[f.away] += a;
    });
    order.sort((x, y) => pts[y] - pts[x] || gd[y] - gd[x] || gf[y] - gf[x]);
    order.forEach((i, rank) => {
      pos[i][rank]++;
      totals[i] += pts[i];
    });
  }
  return table
    .map((t, i) => ({
      team: t.team,
      now: t.pts,
      played: t.played,
      expected: totals[i] / runs,
      title: pos[i][0] / runs,
      top4: pos[i].slice(0, 4).reduce((a, b) => a + b, 0) / runs,
      bottom3: pos[i].slice(-3).reduce((a, b) => a + b, 0) / runs,
      positions: pos[i].map((v) => v / runs),
    }))
    .sort((a, b) => b.expected - a.expected);
}

/** Scoring: skeleton complexity × similarity × early bonus */

import {
  buildMask,
  computeSimilarity,
  normalizeDrawing,
  OFFICIAL_METHOD,
  type SimilarityMethod,
} from "./similarity";

export type { SimilarityMethod };
export { OFFICIAL_METHOD };

export type ComplexityParts = {
  voids: number;
  junctions: number;
  /** Skeleton pixel count */
  skeletonLength: number;
  /** Length normalized for the formula (~pixels / 50) */
  skeletonLengthNorm: number;
  perimeter: number;
  area: number;
  /** perimeter / √area — high for thin spindly ink */
  thinness: number;
  complexity: number;
};

export type ScoreBreakdown = {
  voids: number;
  junctions: number;
  thinness: number;
  skeletonLengthNorm: number;
  complexity: number;
  similarity: number;
  method: SimilarityMethod;
  /** 1.0 at timeout → up to 1.75 when finishing with full time left */
  earlyMultiplier: number;
  score: number;
};

/** Count enclosed empty regions (voids) inside the drawing's bounding box */
function countVoids(mask: Uint8Array, w: number, h: number): number {
  let minX = w,
    minY = h,
    maxX = -1,
    maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return 0;

  minX = Math.max(0, minX - 1);
  minY = Math.max(0, minY - 1);
  maxX = Math.min(w - 1, maxX + 1);
  maxY = Math.min(h - 1, maxY + 1);

  const visited = new Uint8Array(w * h);
  let voids = 0;

  const flood = (sx: number, sy: number, markVoid: boolean) => {
    const stack: number[] = [sy * w + sx];
    visited[sy * w + sx] = 1;
    let touchesBorder = false;
    let i = 0;
    while (i < stack.length) {
      const idx = stack[i++];
      const x = idx % w;
      const y = (idx / w) | 0;
      if (x === minX || x === maxX || y === minY || y === maxY) {
        touchesBorder = true;
      }
      const neighbors = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [nx, ny] of neighbors) {
        if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
        const nidx = ny * w + nx;
        if (visited[nidx] || mask[nidx]) continue;
        visited[nidx] = 1;
        stack.push(nidx);
      }
    }
    if (markVoid && !touchesBorder && stack.length > 4) voids++;
  };

  for (let x = minX; x <= maxX; x++) {
    if (!mask[minY * w + x] && !visited[minY * w + x]) flood(x, minY, false);
    if (!mask[maxY * w + x] && !visited[maxY * w + x]) flood(x, maxY, false);
  }
  for (let y = minY; y <= maxY; y++) {
    if (!mask[y * w + minX] && !visited[y * w + minX]) flood(minX, y, false);
    if (!mask[y * w + maxX] && !visited[y * w + maxX]) flood(maxX, y, false);
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = y * w + x;
      if (!mask[idx] && !visited[idx]) flood(x, y, true);
    }
  }

  return voids;
}

function inkStats(
  mask: Uint8Array,
  w: number,
  h: number
): { area: number; perimeter: number } {
  let area = 0;
  let perimeter = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      area++;
      const edge =
        x === 0 ||
        y === 0 ||
        x === w - 1 ||
        y === h - 1 ||
        !mask[i - 1] ||
        !mask[i + 1] ||
        !mask[i - w] ||
        !mask[i + w];
      if (edge) perimeter++;
    }
  }
  return { area, perimeter };
}

/**
 * Zhang–Suen thinning → 1px skeleton.
 * Neighbors: P2 N, P3 NE, P4 E, P5 SE, P6 S, P7 SW, P8 W, P9 NW.
 */
function zhangSuenThin(mask: Uint8Array, w: number, h: number): Uint8Array {
  const img = new Uint8Array(mask);
  const maxIter = 64;

  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : img[y * w + x];

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;

    for (const step of [1, 2] as const) {
      const toRemove: number[] = [];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          if (!img[y * w + x]) continue;

          const p2 = at(x, y - 1);
          const p3 = at(x + 1, y - 1);
          const p4 = at(x + 1, y);
          const p5 = at(x + 1, y + 1);
          const p6 = at(x, y + 1);
          const p7 = at(x - 1, y + 1);
          const p8 = at(x - 1, y);
          const p9 = at(x - 1, y - 1);
          const neighbors = [p2, p3, p4, p5, p6, p7, p8, p9];
          const B = neighbors.reduce((a, b) => a + b, 0);
          if (B < 2 || B > 6) continue;

          let A = 0;
          for (let i = 0; i < 8; i++) {
            if (neighbors[i] === 0 && neighbors[(i + 1) % 8] === 1) A++;
          }
          if (A !== 1) continue;

          if (step === 1) {
            if (p2 * p4 * p6 !== 0) continue;
            if (p4 * p6 * p8 !== 0) continue;
          } else {
            if (p2 * p4 * p8 !== 0) continue;
            if (p2 * p6 * p8 !== 0) continue;
          }
          toRemove.push(y * w + x);
        }
      }
      for (const idx of toRemove) {
        img[idx] = 0;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return img;
}

function skeletonMetrics(
  skeleton: Uint8Array,
  w: number,
  h: number
): { length: number; junctions: number } {
  let length = 0;
  let junctions = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!skeleton[i]) continue;
      length++;

      const n = [
        skeleton[(y - 1) * w + x],
        skeleton[(y - 1) * w + (x + 1)],
        skeleton[y * w + (x + 1)],
        skeleton[(y + 1) * w + (x + 1)],
        skeleton[(y + 1) * w + x],
        skeleton[(y + 1) * w + (x - 1)],
        skeleton[y * w + (x - 1)],
        skeleton[(y - 1) * w + (x - 1)],
      ];
      let transitions = 0;
      let neighborCount = 0;
      for (let k = 0; k < 8; k++) {
        neighborCount += n[k];
        if (n[k] === 0 && n[(k + 1) % 8] === 1) transitions++;
      }
      // True branch point on a 1px skeleton
      if (transitions >= 3 && neighborCount >= 3) junctions++;
    }
  }

  return { length, junctions };
}

/**
 * complexity = 1 + 2×voids + 2×junctions + 0.5×lengthNorm + 1.5×thinness
 * thinness = perimeter / √area
 */
export function complexityOfMask(
  mask: Uint8Array,
  w: number,
  h: number
): ComplexityParts {
  const voids = countVoids(mask, w, h);
  const { area, perimeter } = inkStats(mask, w, h);

  if (area === 0) {
    return {
      voids: 0,
      junctions: 0,
      skeletonLength: 0,
      skeletonLengthNorm: 0,
      perimeter: 0,
      area: 0,
      thinness: 0,
      complexity: 1,
    };
  }

  const skeleton = zhangSuenThin(mask, w, h);
  const { length, junctions } = skeletonMetrics(skeleton, w, h);
  const skeletonLengthNorm = length / 50;
  const thinness = perimeter / Math.sqrt(area);

  const complexity =
    1 +
    2 * voids +
    2 * junctions +
    0.5 * skeletonLengthNorm +
    1.5 * thinness;

  return {
    voids,
    junctions,
    skeletonLength: length,
    skeletonLengthNorm,
    perimeter,
    area,
    thinness,
    complexity,
  };
}

export function earlyFinishMultiplier(
  secondsLeft: number,
  roundSeconds: number
): number {
  const t = Math.max(0, Math.min(1, secondsLeft / roundSeconds));
  return 1 + t * 0.75;
}

/**
 * Per-canvas complexity, then take the weaker drawing (min) so one fancy
 * panel can't carry a sparse sibling.
 */
export function measureComplexity(
  left: ImageData,
  right: ImageData
): ComplexityParts & { left: ComplexityParts; right: ComplexityParts } {
  const maskL = buildMask(left.data, left.width, left.height);
  const maskR = buildMask(right.data, right.width, right.height);
  const a = complexityOfMask(maskL, left.width, left.height);
  const b = complexityOfMask(maskR, right.width, right.height);
  const weaker = a.complexity <= b.complexity ? a : b;

  return {
    ...weaker,
    left: a,
    right: b,
  };
}

export function scoreDrawings(
  left: ImageData,
  right: ImageData,
  secondsLeft = 0,
  roundSeconds = 60,
  method: SimilarityMethod = OFFICIAL_METHOD
): ScoreBreakdown {
  const measured = measureComplexity(left, right);
  const { voids, junctions, thinness, skeletonLengthNorm, complexity } =
    measured;

  const normSize = 128;
  const maskL = buildMask(left.data, left.width, left.height);
  const maskR = buildMask(right.data, right.width, right.height);
  const normL = normalizeDrawing(left, maskL, normSize);
  const normR = normalizeDrawing(right, maskR, normSize);
  const similarity = computeSimilarity(normL, normR, normSize, method);

  const earlyMultiplier = earlyFinishMultiplier(secondsLeft, roundSeconds);
  const score = Math.round(complexity * similarity * earlyMultiplier * 1000);

  return {
    voids,
    junctions,
    thinness,
    skeletonLengthNorm,
    complexity,
    similarity,
    method,
    earlyMultiplier,
    score,
  };
}

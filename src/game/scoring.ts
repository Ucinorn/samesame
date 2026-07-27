/** Scoring: complexity (voids + intersections) × similarity × early bonus */

import {
  buildMask,
  computeSimilarity,
  normalizeDrawing,
  OFFICIAL_METHOD,
  type SimilarityMethod,
} from "./similarity";

export type { SimilarityMethod };
export { OFFICIAL_METHOD };

export type ScoreBreakdown = {
  voids: number;
  intersections: number;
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

function countIntersections(mask: Uint8Array, w: number, h: number): number {
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;

      const n = [
        mask[(y - 1) * w + x],
        mask[(y - 1) * w + (x + 1)],
        mask[y * w + (x + 1)],
        mask[(y + 1) * w + (x + 1)],
        mask[(y + 1) * w + x],
        mask[(y + 1) * w + (x - 1)],
        mask[y * w + (x - 1)],
        mask[(y - 1) * w + (x - 1)],
      ];
      let transitions = 0;
      for (let i = 0; i < 8; i++) {
        if (n[i] === 0 && n[(i + 1) % 8] === 1) transitions++;
      }
      const neighbors = n.reduce((a, b) => a + b, 0);
      if (transitions >= 3 && neighbors >= 3) count++;
    }
  }
  return Math.max(0, Math.round(count / 8));
}

export function earlyFinishMultiplier(
  secondsLeft: number,
  roundSeconds: number
): number {
  const t = Math.max(0, Math.min(1, secondsLeft / roundSeconds));
  return 1 + t * 0.75;
}

export function measureComplexity(
  left: ImageData,
  right: ImageData
): { voids: number; intersections: number; complexity: number } {
  const maskL = buildMask(left.data, left.width, left.height);
  const maskR = buildMask(right.data, right.width, right.height);

  const voids = Math.round(
    (countVoids(maskL, left.width, left.height) +
      countVoids(maskR, right.width, right.height)) /
      2
  );
  const intersections = Math.round(
    (countIntersections(maskL, left.width, left.height) +
      countIntersections(maskR, right.width, right.height)) /
      2
  );
  const complexity = 1 + voids * 3 + intersections * 2;
  return { voids, intersections, complexity };
}

export function scoreDrawings(
  left: ImageData,
  right: ImageData,
  secondsLeft = 0,
  roundSeconds = 60,
  method: SimilarityMethod = OFFICIAL_METHOD
): ScoreBreakdown {
  const { voids, intersections, complexity } = measureComplexity(left, right);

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
    intersections,
    complexity,
    similarity,
    method,
    earlyMultiplier,
    score,
  };
}

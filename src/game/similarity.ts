/** Similarity metrics for comparing two normalized ink masks */

export type SimilarityMethod =
  | "chamfer_blur"
  | "iou"
  | "rotation"
  | "pca"
  | "chamfer"
  | "fourier"
  | "procrustes"
  | "logpolar"
  | "blur";

export type SimilarityMethodInfo = {
  id: SimilarityMethod;
  label: string;
  blurb: string;
  /** Longer plain-language explanation for the debug dropdown */
  explanation: string;
};

/** Official game scoring method */
export const OFFICIAL_METHOD: SimilarityMethod = "chamfer_blur";

export const SIMILARITY_METHODS: SimilarityMethodInfo[] = [
  {
    id: "chamfer_blur",
    label: "Chamfer + blur (official)",
    blurb: "Average of Chamfer and blurred IoU — used for real scores",
    explanation:
      "The official score. Both drawings are cropped, scaled, and centered first. Then we run Chamfer matching and blurred IoU separately, and take the average of those two similarity scores. Chamfer forgives strokes that almost line up; blur forgives small wiggles. Together they reward “same doodle” without demanding pixel-perfect overlap.",
  },
  {
    id: "iou",
    label: "IoU (baseline)",
    blurb: "Crop, center, scale — then pixel overlap",
    explanation:
      "Intersection over Union on ink pixels. After cropping empty space and fitting both drawings into the same square, we count how many ink pixels sit on top of each other, divided by how many ink pixels exist in either drawing. Strict: a stroke one pixel off counts as a miss.",
  },
  {
    id: "rotation",
    label: "Rotation sweep",
    blurb: "Try small rotations (±20°) and take best IoU",
    explanation:
      "Same as IoU, but we rotate drawing A in small steps from −20° to +20° and keep the best overlap. Helps when one copy is slightly tilted. Does not help with large spins or flips unless you widen the search.",
  },
  {
    id: "pca",
    label: "PCA align",
    blurb: "Rotate both to principal axis, then IoU",
    explanation:
      "Finds each drawing’s long axis (from the spread of ink pixels), rotates both so that axis is horizontal, then runs IoU. Also tries a 180° flip in case the axis points the wrong way. Works well for elongated shapes; weak for round or symmetric blobs with no clear orientation.",
  },
  {
    id: "chamfer",
    label: "Chamfer",
    blurb: "Distance-field match — forgives wobbly strokes",
    explanation:
      "Builds a distance map for each drawing (how far every pixel is from the nearest ink). Then measures how far A’s ink sits from B’s ink, and vice versa. Close-but-not-exact strokes still score well. The mean distance is converted to a 0–1 score so nearer matches score higher.",
  },
  {
    id: "fourier",
    label: "Fourier contour",
    blurb: "Outline descriptors (scale/rotation tolerant)",
    explanation:
      "Traces the outer outline of each drawing, resamples it to a fixed number of points, and turns that loop into Fourier descriptors. We compare the magnitudes of those frequencies (which ignore rotation and scale). Scores the silhouette shape more than internal detail like holes or crossings.",
  },
  {
    id: "procrustes",
    label: "Procrustes",
    blurb: "Align landmark clouds, score residual",
    explanation:
      "Samples points along each outline, then optimally rotates, scales, and translates one point cloud onto the other (Procrustes / Kabsch). Similarity comes from how small the leftover error is after that alignment. Good for “same gesture, different size/angle”; correspondence along the outline can be imperfect on messy doodles.",
  },
  {
    id: "logpolar",
    label: "Log-polar",
    blurb: "Log-polar map + shift search (rot/scale)",
    explanation:
      "Rewrites each drawing in log-polar coordinates around its center: angle becomes one axis, log-distance another. In that space, rotation looks like a horizontal shift and scale like a vertical shift. We try those shifts and take the best overlap. A classic way to tolerate spin and size differences.",
  },
  {
    id: "blur",
    label: "Blurred IoU",
    blurb: "Gaussian soft masks before overlap",
    explanation:
      "Softens both ink masks with a Gaussian blur so each stroke becomes a fuzzy band, then computes a soft IoU on those greyscale values. Strokes that nearly coincide still contribute to the score. Does not fix rotation or big position differences by itself (normalize still handles size/centering).",
  },
];

export function isInk(r: number, g: number, b: number, a: number): boolean {
  return a > 128 && r + g + b < 500;
}

export function buildMask(
  data: Uint8ClampedArray,
  w: number,
  h: number
): Uint8Array {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    mask[i] = isInk(data[o], data[o + 1], data[o + 2], data[o + 3]) ? 1 : 0;
  }
  return mask;
}

type BBox = { minX: number; minY: number; maxX: number; maxY: number };

function inkBounds(mask: Uint8Array, w: number, h: number): BBox | null {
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
  if (maxX < 0) return null;
  return { minX, minY, maxX, maxY };
}

/** Crop ink, scale uniformly, center into a square mask */
export function normalizeDrawing(
  src: ImageData,
  mask: Uint8Array,
  outSize = 128
): Uint8Array {
  const out = new Uint8Array(outSize * outSize);
  const bounds = inkBounds(mask, src.width, src.height);
  if (!bounds) return out;

  const bw = bounds.maxX - bounds.minX + 1;
  const bh = bounds.maxY - bounds.minY + 1;
  const pad = Math.max(2, Math.round(Math.max(bw, bh) * 0.04));
  const boxW = bw + pad * 2;
  const boxH = bh + pad * 2;
  const scale = Math.min(outSize / boxW, outSize / boxH);
  const drawW = boxW * scale;
  const drawH = boxH * scale;
  const offsetX = (outSize - drawW) / 2;
  const offsetY = (outSize - drawH) / 2;

  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      const sx = (x - offsetX) / scale - pad + bounds.minX;
      const sy = (y - offsetY) / scale - pad + bounds.minY;
      const ix = Math.round(sx);
      const iy = Math.round(sy);
      if (ix < 0 || iy < 0 || ix >= src.width || iy >= src.height) continue;
      out[y * outSize + x] = mask[iy * src.width + ix];
    }
  }
  return out;
}

export function maskIoU(a: Uint8Array, b: Uint8Array): number {
  let inkA = 0;
  let inkB = 0;
  let match = 0;
  for (let i = 0; i < a.length; i++) {
    const ia = a[i];
    const ib = b[i];
    if (ia) inkA++;
    if (ib) inkB++;
    if (ia && ib) match++;
  }
  const union = inkA + inkB - match;
  if (union === 0) return 0;
  return match / union;
}

function countInk(mask: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) n++;
  return n;
}

function centroid(mask: Uint8Array, size: number): { x: number; y: number } | null {
  let sx = 0,
    sy = 0,
    n = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!mask[y * size + x]) continue;
      sx += x;
      sy += y;
      n++;
    }
  }
  if (!n) return null;
  return { x: sx / n, y: sy / n };
}

/** Rotate mask around center (degrees, CCW) */
export function rotateMask(
  mask: Uint8Array,
  size: number,
  degrees: number
): Uint8Array {
  const out = new Uint8Array(size * size);
  if (degrees === 0) {
    out.set(mask);
    return out;
  }
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const sx = cos * dx + sin * dy + cx;
      const sy = -sin * dx + cos * dy + cy;
      const ix = Math.round(sx);
      const iy = Math.round(sy);
      if (ix < 0 || iy < 0 || ix >= size || iy >= size) continue;
      out[y * size + x] = mask[iy * size + ix];
    }
  }
  return out;
}

// —— 1. Baseline IoU ——
function similarityIoU(a: Uint8Array, b: Uint8Array): number {
  return maskIoU(a, b);
}

// —— 2. Rotation sweep ——
function similarityRotation(
  a: Uint8Array,
  b: Uint8Array,
  size: number
): number {
  let best = 0;
  for (let deg = -20; deg <= 20; deg += 4) {
    const rotated = rotateMask(a, size, deg);
    best = Math.max(best, maskIoU(rotated, b));
  }
  return best;
}

// —— 3. PCA principal-axis align ——
function principalAngle(mask: Uint8Array, size: number): number {
  const c = centroid(mask, size);
  if (!c) return 0;
  let cxx = 0,
    cyy = 0,
    cxy = 0,
    n = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!mask[y * size + x]) continue;
      const dx = x - c.x;
      const dy = y - c.y;
      cxx += dx * dx;
      cyy += dy * dy;
      cxy += dx * dy;
      n++;
    }
  }
  if (n < 3) return 0;
  // angle of major eigenvector
  return (0.5 * Math.atan2(2 * cxy, cxx - cyy) * 180) / Math.PI;
}

function similarityPca(a: Uint8Array, b: Uint8Array, size: number): number {
  const angA = principalAngle(a, size);
  const angB = principalAngle(b, size);
  const alignedA = rotateMask(a, size, -angA);
  const alignedB = rotateMask(b, size, -angB);
  // Also try +180 on one (axis flip ambiguity)
  const flipA = rotateMask(alignedA, size, 180);
  return Math.max(maskIoU(alignedA, alignedB), maskIoU(flipA, alignedB));
}

// —— 4. Chamfer / distance transform ——
function distanceTransform(mask: Uint8Array, size: number): Float32Array {
  const INF = 1e6;
  const dist = new Float32Array(size * size);
  for (let i = 0; i < dist.length; i++) dist[i] = mask[i] ? 0 : INF;

  // Forward pass
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (x > 0) dist[i] = Math.min(dist[i], dist[i - 1] + 1);
      if (y > 0) dist[i] = Math.min(dist[i], dist[i - size] + 1);
      if (x > 0 && y > 0) dist[i] = Math.min(dist[i], dist[i - size - 1] + Math.SQRT2);
      if (x + 1 < size && y > 0)
        dist[i] = Math.min(dist[i], dist[i - size + 1] + Math.SQRT2);
    }
  }
  // Backward pass
  for (let y = size - 1; y >= 0; y--) {
    for (let x = size - 1; x >= 0; x--) {
      const i = y * size + x;
      if (x + 1 < size) dist[i] = Math.min(dist[i], dist[i + 1] + 1);
      if (y + 1 < size) dist[i] = Math.min(dist[i], dist[i + size] + 1);
      if (x + 1 < size && y + 1 < size)
        dist[i] = Math.min(dist[i], dist[i + size + 1] + Math.SQRT2);
      if (x > 0 && y + 1 < size)
        dist[i] = Math.min(dist[i], dist[i + size - 1] + Math.SQRT2);
    }
  }
  return dist;
}

function meanChamfer(
  ink: Uint8Array,
  otherDist: Float32Array
): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    sum += otherDist[i];
    n++;
  }
  return n ? sum / n : 1e6;
}

function similarityChamfer(
  a: Uint8Array,
  b: Uint8Array,
  size: number
): number {
  if (!countInk(a) || !countInk(b)) return 0;
  const distA = distanceTransform(a, size);
  const distB = distanceTransform(b, size);
  const ab = meanChamfer(a, distB);
  const ba = meanChamfer(b, distA);
  const mean = (ab + ba) / 2;
  // ~3px mean distance → decent match; map to 0–1
  return 1 / (1 + mean / 3);
}

// —— 5. Fourier contour descriptors ——
type Pt = { x: number; y: number };

function traceContour(mask: Uint8Array, size: number): Pt[] {
  // Find starting boundary pixel
  let sx = -1,
    sy = -1;
  outer: for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!mask[y * size + x]) continue;
      // edge if any 4-neighbor empty/OOB
      if (
        x === 0 ||
        y === 0 ||
        x === size - 1 ||
        y === size - 1 ||
        !mask[y * size + x - 1] ||
        !mask[y * size + x + 1] ||
        !mask[(y - 1) * size + x] ||
        !mask[(y + 1) * size + x]
      ) {
        sx = x;
        sy = y;
        break outer;
      }
    }
  }
  if (sx < 0) return [];

  // Moore neighborhood clockwise from west
  const dx = [1, 1, 0, -1, -1, -1, 0, 1];
  const dy = [0, 1, 1, 1, 0, -1, -1, -1];
  const pts: Pt[] = [];
  let x = sx,
    y = sy;
  let dir = 0;
  const maxSteps = size * size;
  for (let step = 0; step < maxSteps; step++) {
    pts.push({ x, y });
    // start search from dir-2 (Moore)
    let found = false;
    for (let k = 0; k < 8; k++) {
      const nd = (dir + 6 + k) % 8; // turn left-ish first
      const nx = x + dx[nd];
      const ny = y + dy[nd];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (!mask[ny * size + nx]) continue;
      x = nx;
      y = ny;
      dir = nd;
      found = true;
      break;
    }
    if (!found) break;
    if (x === sx && y === sy && pts.length > 8) break;
  }
  return pts;
}

function resampleContour(pts: Pt[], n: number): Pt[] {
  if (pts.length < 2) return [];
  const seg: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    seg.push(total);
  }
  // close loop
  total += Math.hypot(
    pts[0].x - pts[pts.length - 1].x,
    pts[0].y - pts[pts.length - 1].y
  );
  if (total < 1e-6) return [];

  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * total;
    let j = 0;
    while (j < seg.length - 1 && seg[j + 1] < t) j++;
    const t0 = seg[j];
    const t1 = j + 1 < seg.length ? seg[j + 1] : total;
    const p0 = pts[j];
    const p1 = j + 1 < pts.length ? pts[j + 1] : pts[0];
    const u = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    out.push({ x: p0.x + (p1.x - p0.x) * u, y: p0.y + (p1.y - p0.y) * u });
  }
  return out;
}

/** Rotation-invariant Fourier descriptor magnitudes (skip DC) */
function fourierMagnitudes(pts: Pt[], coeffs = 16): Float64Array {
  const n = pts.length;
  const mags = new Float64Array(coeffs);
  if (n < 4) return mags;

  // center
  let cx = 0,
    cy = 0;
  for (const p of pts) {
    cx += p.x;
    cy += p.y;
  }
  cx /= n;
  cy /= n;

  // complex DFT of z = (x-cx) + i(y-cy)
  for (let k = 1; k <= coeffs; k++) {
    let re = 0,
      im = 0;
    for (let t = 0; t < n; t++) {
      const ang = (-2 * Math.PI * k * t) / n;
      const zx = pts[t].x - cx;
      const zy = pts[t].y - cy;
      re += zx * Math.cos(ang) - zy * Math.sin(ang);
      im += zx * Math.sin(ang) + zy * Math.cos(ang);
    }
    mags[k - 1] = Math.hypot(re, im) / n;
  }

  // scale-normalize by first harmonic
  const s = mags[0] || 1;
  for (let i = 0; i < coeffs; i++) mags[i] /= s;
  return mags;
}

function cosineSim(a: Float64Array, b: Float64Array): number {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na < 1e-12 || nb < 1e-12) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(na) * Math.sqrt(nb))));
}

function similarityFourier(
  a: Uint8Array,
  b: Uint8Array,
  size: number
): number {
  const ca = resampleContour(traceContour(a, size), 64);
  const cb = resampleContour(traceContour(b, size), 64);
  if (ca.length < 8 || cb.length < 8) return maskIoU(a, b);
  return cosineSim(fourierMagnitudes(ca), fourierMagnitudes(cb));
}

// —— 6. Procrustes landmark alignment ——
function sampleInkPoints(mask: Uint8Array, size: number, n: number): Pt[] {
  const ink: Pt[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (mask[y * size + x]) ink.push({ x, y });
    }
  }
  if (ink.length === 0) return [];
  // Prefer contour if available
  const contour = resampleContour(traceContour(mask, size), n);
  if (contour.length >= n / 2) return contour;

  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    out.push(ink[Math.floor((i * ink.length) / n) % ink.length]);
  }
  return out;
}

/** Kabsch: optimal rotation aligning A→B (centered). Returns RMSE after align. */
function procrustesRmse(a: Pt[], b: Pt[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 3) return 1e6;

  let ax = 0,
    ay = 0,
    bx = 0,
    by = 0;
  for (let i = 0; i < n; i++) {
    ax += a[i].x;
    ay += a[i].y;
    bx += b[i].x;
    by += b[i].y;
  }
  ax /= n;
  ay /= n;
  bx /= n;
  by /= n;

  // covariance H = A^T B
  let h00 = 0,
    h01 = 0,
    h10 = 0,
    h11 = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i].x - ax;
    const ya = a[i].y - ay;
    const xb = b[i].x - bx;
    const yb = b[i].y - by;
    h00 += xa * xb;
    h01 += xa * yb;
    h10 += ya * xb;
    h11 += ya * yb;
  }

  // For 2D, R from SVD of H — closed form via polar decomposition-ish:
  // angle = atan2(h10 - h01, h00 + h11) for proper rotation
  const ang = Math.atan2(h10 - h01, h00 + h11);
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);

  // scale: rms(B) / rms(A)
  let varA = 0,
    varB = 0;
  for (let i = 0; i < n; i++) {
    varA += (a[i].x - ax) ** 2 + (a[i].y - ay) ** 2;
    varB += (b[i].x - bx) ** 2 + (b[i].y - by) ** 2;
  }
  const scale = varA > 1e-8 ? Math.sqrt(varB / varA) : 1;

  let err = 0;
  for (let i = 0; i < n; i++) {
    const xa = (a[i].x - ax) * scale;
    const ya = (a[i].y - ay) * scale;
    const rx = cos * xa - sin * ya + bx;
    const ry = sin * xa + cos * ya + by;
    err += (rx - b[i].x) ** 2 + (ry - b[i].y) ** 2;
  }
  return Math.sqrt(err / n);
}

function similarityProcrustes(
  a: Uint8Array,
  b: Uint8Array,
  size: number
): number {
  const pa = sampleInkPoints(a, size, 48);
  const pb = sampleInkPoints(b, size, 48);
  if (pa.length < 3 || pb.length < 3) return 0;
  // Try a few circular shifts of contour correspondence
  let best = 1e6;
  const shifts = 8;
  for (let s = 0; s < shifts; s++) {
    const shifted = pa.map((_, i) => pa[(i + Math.floor((s * pa.length) / shifts)) % pa.length]);
    best = Math.min(best, procrustesRmse(shifted, pb));
    // reverse winding
    const rev = [...shifted].reverse();
    best = Math.min(best, procrustesRmse(rev, pb));
  }
  return 1 / (1 + best / 4);
}

// —— 7. Log-polar + shift search ——
function toLogPolar(
  mask: Uint8Array,
  size: number,
  nTheta = 64,
  nRho = 48
): Uint8Array {
  const out = new Uint8Array(nTheta * nRho);
  const c = centroid(mask, size) ?? { x: (size - 1) / 2, y: (size - 1) / 2 };
  const maxRho = Math.hypot(size / 2, size / 2);
  for (let ti = 0; ti < nTheta; ti++) {
    const theta = (ti / nTheta) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    for (let ri = 0; ri < nRho; ri++) {
      // log spacing
      const rho = Math.exp((ri / (nRho - 1)) * Math.log(maxRho + 1)) - 1;
      const x = Math.round(c.x + cos * rho);
      const y = Math.round(c.y + sin * rho);
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      out[ti * nRho + ri] = mask[y * size + x];
    }
  }
  return out;
}

function logPolarIoUShift(
  a: Uint8Array,
  b: Uint8Array,
  nTheta: number,
  nRho: number
): number {
  let best = 0;
  // Rotation ≈ theta shift; scale ≈ rho shift (small)
  for (let dTheta = 0; dTheta < nTheta; dTheta += 2) {
    for (let dRho = -4; dRho <= 4; dRho += 2) {
      let match = 0,
        union = 0;
      for (let ti = 0; ti < nTheta; ti++) {
        const ta = ti;
        const tb = (ti + dTheta) % nTheta;
        for (let ri = 0; ri < nRho; ri++) {
          const ra = ri;
          const rb = ri + dRho;
          if (rb < 0 || rb >= nRho) {
            if (a[ta * nRho + ra]) union++;
            continue;
          }
          const va = a[ta * nRho + ra];
          const vb = b[tb * nRho + rb];
          if (va || vb) union++;
          if (va && vb) match++;
        }
      }
      if (union > 0) best = Math.max(best, match / union);
    }
  }
  return best;
}

function similarityLogPolar(
  a: Uint8Array,
  b: Uint8Array,
  size: number
): number {
  if (!countInk(a) || !countInk(b)) return 0;
  const nTheta = 64;
  const nRho = 48;
  const la = toLogPolar(a, size, nTheta, nRho);
  const lb = toLogPolar(b, size, nTheta, nRho);
  return logPolarIoUShift(la, lb, nTheta, nRho);
}

// —— 8. Blurred / soft IoU ——
function gaussianBlur(
  mask: Uint8Array,
  size: number,
  radius = 2.5
): Float32Array {
  const sigma = radius;
  const kernR = Math.max(1, Math.ceil(sigma * 2.5));
  const kern: number[] = [];
  let ksum = 0;
  for (let i = -kernR; i <= kernR; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kern.push(v);
    ksum += v;
  }
  for (let i = 0; i < kern.length; i++) kern[i] /= ksum;

  const tmp = new Float32Array(size * size);
  const out = new Float32Array(size * size);

  // horizontal
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = 0;
      for (let k = -kernR; k <= kernR; k++) {
        const xx = Math.min(size - 1, Math.max(0, x + k));
        acc += mask[y * size + xx] * kern[k + kernR];
      }
      tmp[y * size + x] = acc;
    }
  }
  // vertical
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = 0;
      for (let k = -kernR; k <= kernR; k++) {
        const yy = Math.min(size - 1, Math.max(0, y + k));
        acc += tmp[yy * size + x] * kern[k + kernR];
      }
      out[y * size + x] = acc;
    }
  }
  return out;
}

function softIoU(a: Float32Array, b: Float32Array): number {
  let inter = 0,
    union = 0;
  for (let i = 0; i < a.length; i++) {
    inter += Math.min(a[i], b[i]);
    union += Math.max(a[i], b[i]);
  }
  return union > 1e-8 ? inter / union : 0;
}

function similarityBlur(
  a: Uint8Array,
  b: Uint8Array,
  size: number
): number {
  return softIoU(gaussianBlur(a, size), gaussianBlur(b, size));
}

/** Official: mean of Chamfer distance match and soft/blurred IoU */
function similarityChamferBlur(
  a: Uint8Array,
  b: Uint8Array,
  size: number
): number {
  return (similarityChamfer(a, b, size) + similarityBlur(a, b, size)) / 2;
}

export function computeSimilarity(
  a: Uint8Array,
  b: Uint8Array,
  size: number,
  method: SimilarityMethod
): number {
  switch (method) {
    case "chamfer_blur":
      return similarityChamferBlur(a, b, size);
    case "iou":
      return similarityIoU(a, b);
    case "rotation":
      return similarityRotation(a, b, size);
    case "pca":
      return similarityPca(a, b, size);
    case "chamfer":
      return similarityChamfer(a, b, size);
    case "fourier":
      return similarityFourier(a, b, size);
    case "procrustes":
      return similarityProcrustes(a, b, size);
    case "logpolar":
      return similarityLogPolar(a, b, size);
    case "blur":
      return similarityBlur(a, b, size);
    default:
      return similarityChamferBlur(a, b, size);
  }
}

export function compareAllMethods(
  left: ImageData,
  right: ImageData,
  size = 128
): { method: SimilarityMethod; label: string; similarity: number }[] {
  const maskL = buildMask(left.data, left.width, left.height);
  const maskR = buildMask(right.data, right.width, right.height);
  const normL = normalizeDrawing(left, maskL, size);
  const normR = normalizeDrawing(right, maskR, size);

  return SIMILARITY_METHODS.map((m) => ({
    method: m.id,
    label: m.label,
    similarity: computeSimilarity(normL, normR, size, m.id),
  }));
}

/** Shared stamp geometry — preview ghost and canvas ink must match */

export type StampShape = "square" | "circle" | "triangle";

export const STAMP_PEN = 5.5;

/**
 * Trace the stamp outline into a canvas context (path only — caller strokes).
 * Drawn centered on (x, y). Optional rotation in degrees (clockwise-positive CSS-style:
 * canvas y-down, so positive angle matches CSS rotate).
 */
export function traceStamp(
  ctx: CanvasRenderingContext2D,
  shape: StampShape,
  x: number,
  y: number,
  size: number,
  rotationDeg = 0
) {
  const s = Math.max(8, size);
  const half = s / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(0, 0, half, 0, Math.PI * 2);
  } else if (shape === "square") {
    ctx.rect(-half, -half, s, s);
  } else {
    // Equilateral; centroid at origin so rotation doesn't wobble
    const h = (s * Math.SQRT3) / 2;
    ctx.moveTo(0, (-2 * h) / 3);
    ctx.lineTo(half, h / 3);
    ctx.lineTo(-half, h / 3);
    ctx.closePath();
  }
  ctx.restore();
}

/** SVG path `d` for the same geometry, centroid/center at mid of a size×size box. */
export function stampSvgPath(shape: StampShape, size: number): string {
  const s = Math.max(8, size);
  const c = s / 2;
  const half = s / 2;
  if (shape === "circle") {
    return [
      `M ${c + half} ${c}`,
      `A ${half} ${half} 0 1 1 ${c - half} ${c}`,
      `A ${half} ${half} 0 1 1 ${c + half} ${c}`,
      "Z",
    ].join(" ");
  }
  if (shape === "square") {
    return `M ${c - half} ${c - half} h ${s} v ${s} h ${-s} Z`;
  }
  const h = (s * Math.SQRT3) / 2;
  const tipY = c - (2 * h) / 3;
  const baseY = c + h / 3;
  return `M ${c} ${tipY} L ${c + half} ${baseY} L ${c - half} ${baseY} Z`;
}

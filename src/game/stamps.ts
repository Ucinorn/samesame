/** Shared stamp geometry — preview ghost and canvas ink must match */

export type StampShape = "square" | "circle" | "triangle";

export const STAMP_PEN = 5.5;

/** Trace the stamp outline into a canvas context (path only — caller strokes). */
export function traceStamp(
  ctx: CanvasRenderingContext2D,
  shape: StampShape,
  x: number,
  y: number,
  size: number
) {
  const s = Math.max(8, size);
  const half = s / 2;
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(x, y, half, 0, Math.PI * 2);
  } else if (shape === "square") {
    ctx.rect(x - half, y - half, s, s);
  } else {
    const h = (s * Math.SQRT3) / 2;
    ctx.moveTo(x, y - h / 2);
    ctx.lineTo(x + half, y + h / 2);
    ctx.lineTo(x - half, y + h / 2);
    ctx.closePath();
  }
}

/** SVG path `d` for the same geometry, centered in a size×size box. */
export function stampSvgPath(shape: StampShape, size: number): string {
  const s = Math.max(8, size);
  const c = s / 2;
  const half = s / 2;
  if (shape === "circle") {
    // Full circle as SVG arc pair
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
  return `M ${c} ${c - h / 2} L ${c + half} ${c + h / 2} L ${c - half} ${c + h / 2} Z`;
}

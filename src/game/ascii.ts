/** Downsample an ImageData mask into a compact ASCII doodle */

const RAMP = " .:-=+*#%@";

function isInk(r: number, g: number, b: number, a: number): boolean {
  return a > 128 && r + g + b < 500;
}

/**
 * Convert canvas pixels to a text drawing (default ~48×24).
 * Ink density per cell maps to a character in the ramp.
 */
export function imageDataToAscii(
  image: ImageData,
  cols = 48,
  rows = 24
): string {
  const { width: w, height: h, data } = image;
  const lines: string[] = [];

  for (let row = 0; row < rows; row++) {
    let line = "";
    const y0 = Math.floor((row * h) / rows);
    const y1 = Math.floor(((row + 1) * h) / rows);
    for (let col = 0; col < cols; col++) {
      const x0 = Math.floor((col * w) / cols);
      const x1 = Math.floor(((col + 1) * w) / cols);
      let ink = 0;
      let total = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const o = (y * w + x) * 4;
          total++;
          if (isInk(data[o], data[o + 1], data[o + 2], data[o + 3])) ink++;
        }
      }
      const density = total ? ink / total : 0;
      const idx = Math.min(
        RAMP.length - 1,
        Math.floor(density * RAMP.length)
      );
      line += density < 0.04 ? " " : RAMP[idx];
    }
    lines.push(line);
  }

  return lines.join("\n");
}

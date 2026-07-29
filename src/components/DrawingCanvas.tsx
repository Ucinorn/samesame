import { onCleanup, onMount } from "solid-js";
import { STAMP_PEN, traceStamp, type StampShape } from "../game/stamps";

export type { StampShape };

type Props = {
  label: string;
  disabled?: boolean;
  width?: number;
  height?: number;
  ref?: (api: DrawingCanvasApi) => void;
};

export type DrawingCanvasApi = {
  clear: () => void;
  getImageData: () => ImageData;
  canvas: () => HTMLCanvasElement | undefined;
  /** Stamp outline at canvas coords; size is diameter / side length in canvas px */
  stamp: (
    shape: StampShape,
    x: number,
    y: number,
    size: number,
    rotationDeg?: number
  ) => void;
  /** Convert page coords → canvas coords if pointer is over this canvas */
  hitTest: (
    clientX: number,
    clientY: number
  ) => { x: number; y: number; scale: number } | null;
};

const GRID = 8;
const PEN = 5.5;
/** How strongly the chase target is pulled toward the grid lattice */
const GRID_PULL = 0.65;
/** Per-frame chase toward target — lower = more lag, harder to steer */
const FOLLOW = 0.18;
const DAMP = 0.78;

/** Soft-pull toward nearest grid point (axis + 45° lattice) */
function softGridTarget(x: number, y: number) {
  const gx = Math.round(x / GRID) * GRID;
  const gy = Math.round(y / GRID) * GRID;
  return {
    x: x + (gx - x) * GRID_PULL,
    y: y + (gy - y) * GRID_PULL,
  };
}

export function DrawingCanvas(props: Props) {
  let canvas!: HTMLCanvasElement;
  let ctx!: CanvasRenderingContext2D;
  let drawing = false;
  let pointerX = 0;
  let pointerY = 0;
  /** Lagged tip that the ink follows */
  let tipX = 0;
  let tipY = 0;
  /** Previous tip — bezier control point */
  let ctrlX = 0;
  let ctrlY = 0;
  /** Last curve endpoint (midpoint chain) */
  let endX = 0;
  let endY = 0;
  let velX = 0;
  let velY = 0;
  let hasStroke = false;
  let rafId = 0;
  /** Cached so pointer moves don't layout-thrash via getBoundingClientRect */
  let rectCache: DOMRect | null = null;

  const w = () => props.width ?? 320;
  const h = () => props.height ?? 320;

  function inkStyle() {
    ctx.strokeStyle = "#1a1a1a";
    ctx.fillStyle = "#1a1a1a";
    ctx.lineWidth = PEN;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  function getPos(e: PointerEvent) {
    const rect = rectCache ?? canvas.getBoundingClientRect();
    rectCache = rect;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function paintCurve(
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number
  ) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }

  function advanceTip(forceCatchUp = false) {
    const target = softGridTarget(pointerX, pointerY);
    const follow = forceCatchUp ? 0.4 : FOLLOW;

    velX = (velX + (target.x - tipX) * follow) * DAMP;
    velY = (velY + (target.y - tipY) * follow) * DAMP;
    tipX += velX;
    tipY += velY;
    tipX = Math.max(0, Math.min(canvas.width - 1, tipX));
    tipY = Math.max(0, Math.min(canvas.height - 1, tipY));

    if (hasStroke) {
      const midX = (ctrlX + tipX) / 2;
      const midY = (ctrlY + tipY) / 2;
      const dist = Math.hypot(midX - endX, midY - endY);
      if (dist > 0.35) {
        paintCurve(endX, endY, ctrlX, ctrlY, midX, midY);
        endX = midX;
        endY = midY;
      }
      ctrlX = tipX;
      ctrlY = tipY;
    }

    return Math.hypot(target.x - tipX, target.y - tipY);
  }

  function tick() {
    if (!drawing) {
      rafId = 0;
      return;
    }
    advanceTip(false);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function flushCatchUp() {
    for (let i = 0; i < 28; i++) {
      const rem = advanceTip(true);
      if (rem < 1.2 && Math.hypot(velX, velY) < 0.35) break;
    }
    if (hasStroke && (tipX !== endX || tipY !== endY)) {
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      endX = tipX;
      endY = tipY;
    }
  }

  function onPointerDown(e: PointerEvent) {
    if (props.disabled) return;
    rectCache = canvas.getBoundingClientRect();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    hasStroke = true;
    const raw = getPos(e);
    const start = softGridTarget(raw.x, raw.y);
    pointerX = raw.x;
    pointerY = raw.y;
    tipX = ctrlX = endX = start.x;
    tipY = ctrlY = endY = start.y;
    velX = 0;
    velY = 0;

    inkStyle();
    ctx.beginPath();
    ctx.arc(tipX, tipY, PEN / 2, 0, Math.PI * 2);
    ctx.fill();

    startLoop();
  }

  function onPointerMove(e: PointerEvent) {
    if (!drawing || props.disabled) return;
    const raw = getPos(e);
    pointerX = raw.x;
    pointerY = raw.y;
  }

  function onPointerUp() {
    if (!drawing) return;
    drawing = false;
    stopLoop();
    flushCatchUp();
    hasStroke = false;
    velX = 0;
    velY = 0;
    rectCache = null;
  }

  function clear() {
    stopLoop();
    drawing = false;
    hasStroke = false;
    velX = 0;
    velY = 0;
    rectCache = null;
    ctx.fillStyle = "#f2efe6";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    inkStyle();
  }

  function getImageData(): ImageData {
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  function hitTest(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      /** canvas-px per CSS-px (x axis; canvases are square) */
      scale: scaleX,
    };
  }

  function stamp(
    shape: StampShape,
    x: number,
    y: number,
    size: number,
    rotationDeg = 0
  ) {
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = STAMP_PEN;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    traceStamp(ctx, shape, x, y, size, rotationDeg);
    ctx.stroke();
  }

  onMount(() => {
    canvas.width = w();
    canvas.height = h();
    // Must set willReadFrequently on the *first* getContext — scoring reads pixels back
    ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    clear();
    props.ref?.({
      clear,
      getImageData,
      canvas: () => canvas,
      stamp,
      hitTest,
    });
  });

  onCleanup(() => {
    drawing = false;
    stopLoop();
  });

  return (
    <div class="canvas-wrap">
      <div class="canvas-label">{props.label}</div>
      <canvas
        ref={canvas!}
        class="draw-canvas"
        classList={{ disabled: !!props.disabled }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
    </div>
  );
}

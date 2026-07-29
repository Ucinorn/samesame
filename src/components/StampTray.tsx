import { createSignal, For, onCleanup, Show } from "solid-js";
import type { DrawingCanvasApi } from "./DrawingCanvas";
import { STAMP_PEN, stampSvgPath, type StampShape } from "../game/stamps";

type Props = {
  disabled?: boolean;
  targets: () => (DrawingCanvasApi | undefined)[];
};

const SHAPES: StampShape[] = ["square", "circle", "triangle"];

const SIZE_MIN = 52;
const SIZE_MAX = 150;
/** Screen px of growth per second while held */
const GROW_PER_SEC = 36;
/** Degrees per second while held */
const ROTATE_DEG_PER_SEC = 28;

type DragState = {
  shape: StampShape;
  x: number;
  y: number;
  /** Size in CSS/screen pixels — must convert by canvas scale on drop */
  size: number;
  rotation: number;
  startedAt: number;
  pointerId: number;
  stroke: number;
};

export function StampTray(props: Props) {
  const [drag, setDrag] = createSignal<DragState | null>(null);
  let live: DragState | null = null;
  let growRaf = 0;

  function estimateStroke(): number {
    for (const api of props.targets()) {
      const c = api?.canvas();
      if (!c) continue;
      const rect = c.getBoundingClientRect();
      if (rect.width > 0) return STAMP_PEN * (rect.width / c.width);
    }
    return 3.2;
  }

  function publish() {
    setDrag(live ? { ...live } : null);
  }

  function stopGrow() {
    if (growRaf) {
      cancelAnimationFrame(growRaf);
      growRaf = 0;
    }
  }

  function tickGrow() {
    if (!live) {
      growRaf = 0;
      return;
    }
    const held = (performance.now() - live.startedAt) / 1000;
    live.size = Math.min(SIZE_MAX, SIZE_MIN + held * GROW_PER_SEC);
    live.rotation = held * ROTATE_DEG_PER_SEC;
    live.stroke = estimateStroke();
    publish();
    growRaf = requestAnimationFrame(tickGrow);
  }

  function onStampDown(shape: StampShape, e: PointerEvent) {
    if (props.disabled) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    live = {
      shape,
      x: e.clientX,
      y: e.clientY,
      size: SIZE_MIN,
      rotation: 0,
      startedAt: performance.now(),
      pointerId: e.pointerId,
      stroke: estimateStroke(),
    };
    publish();
    stopGrow();
    growRaf = requestAnimationFrame(tickGrow);
  }

  function onStampMove(e: PointerEvent) {
    if (!live || live.pointerId !== e.pointerId) return;
    live.x = e.clientX;
    live.y = e.clientY;
    live.stroke = estimateStroke();
    publish();
  }

  function onStampUp(e: PointerEvent) {
    if (!live || live.pointerId !== e.pointerId) return;
    stopGrow();

    const held = (performance.now() - live.startedAt) / 1000;
    const screenSize = Math.min(SIZE_MAX, SIZE_MIN + held * GROW_PER_SEC);
    const rotation = held * ROTATE_DEG_PER_SEC;
    const shape = live.shape;

    for (const api of props.targets()) {
      if (!api) continue;
      const hit = api.hitTest(e.clientX, e.clientY);
      if (hit) {
        api.stamp(shape, hit.x, hit.y, screenSize * hit.scale, rotation);
        break;
      }
    }

    live = null;
    publish();
  }

  onCleanup(stopGrow);

  return (
    <div class="stamp-tray" classList={{ disabled: !!props.disabled }}>
      <div class="stamp-label">
        stamps — hold to grow &amp; rotate, drop on a canvas
      </div>
      <div class="stamp-row">
        <For each={SHAPES}>
          {(shape) => (
            <button
              type="button"
              class="stamp"
              classList={{ [shape]: true }}
              disabled={props.disabled}
              aria-label={`${shape} stamp`}
              onPointerDown={(e) => onStampDown(shape, e)}
              onPointerMove={onStampMove}
              onPointerUp={onStampUp}
              onPointerCancel={onStampUp}
            >
              <StampGlyph shape={shape} size={44} stroke={3} />
            </button>
          )}
        </For>
      </div>

      <Show when={drag()}>
        {(d) => (
          <div
            class="stamp-ghost"
            style={{
              left: `${d().x}px`,
              top: `${d().y}px`,
              width: `${d().size}px`,
              height: `${d().size}px`,
              transform: `translate(-50%, -50%) rotate(${d().rotation}deg)`,
            }}
          >
            <StampGlyph
              shape={d().shape}
              size={d().size}
              stroke={d().stroke}
            />
          </div>
        )}
      </Show>
    </div>
  );
}

/** Same geometry as canvas `traceStamp`, sized in CSS pixels. */
function StampGlyph(props: {
  shape: StampShape;
  size: number;
  stroke: number;
}) {
  const s = () => Math.max(8, props.size);
  return (
    <svg
      width={s()}
      height={s()}
      viewBox={`0 0 ${s()} ${s()}`}
      overflow="visible"
      aria-hidden="true"
    >
      <path
        d={stampSvgPath(props.shape, s())}
        fill="none"
        stroke="currentColor"
        stroke-width={props.stroke}
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

import { createSignal, For, Show } from "solid-js";
import {
  SIMILARITY_METHODS,
  compareAllMethods,
  computeSimilarity,
  buildMask,
  normalizeDrawing,
  type SimilarityMethod,
} from "../game/similarity";
import { measureComplexity } from "../game/scoring";

export type DebugRow = {
  method: SimilarityMethod;
  label: string;
  similarity: number;
  score: number;
};

type Props = {
  getImages: () => { left: ImageData; right: ImageData } | null;
};

export function DebugMenu(props: Props) {
  const [open, setOpen] = createSignal(false);
  const [rows, setRows] = createSignal<DebugRow[]>([]);
  const [active, setActive] = createSignal<SimilarityMethod | "all" | null>(null);
  const [error, setError] = createSignal("");
  const [expanded, setExpanded] = createSignal<SimilarityMethod | null>(null);

  function toggleExplain(id: SimilarityMethod) {
    setExpanded((cur) => (cur === id ? null : id));
  }

  function run(method: SimilarityMethod | "all") {
    const imgs = props.getImages();
    if (!imgs) {
      setError("draw something in both canvases first");
      setRows([]);
      return;
    }
    setError("");
    setActive(method);

    const { complexity } = measureComplexity(imgs.left, imgs.right);

    const size = 128;
    const maskL = buildMask(imgs.left.data, imgs.left.width, imgs.left.height);
    const maskR = buildMask(imgs.right.data, imgs.right.width, imgs.right.height);
    const normL = normalizeDrawing(imgs.left, maskL, size);
    const normR = normalizeDrawing(imgs.right, maskR, size);

    if (method === "all") {
      const results = compareAllMethods(imgs.left, imgs.right, size);
      setRows(
        results.map((r) => ({
          ...r,
          score: Math.round(complexity * r.similarity * 1000),
        }))
      );
    } else {
      const info = SIMILARITY_METHODS.find((m) => m.id === method)!;
      const similarity = computeSimilarity(normL, normR, size, method);
      setRows([
        {
          method,
          label: info.label,
          similarity,
          score: Math.round(complexity * similarity * 1000),
        },
      ]);
    }
  }

  return (
    <section class="panel debug">
      <button
        type="button"
        class="debug-toggle"
        onClick={() => setOpen((o) => !o)}
      >
        debug: similarity {open() ? "▾" : "▸"}
      </button>

      <Show when={open()}>
        <p class="debug-hint">
          Draw in A and B (game or sandbox), then score with each metric.
          Scores here use complexity × similarity (no early-finish bonus).
          Use the arrow next to a method for a plain-language explanation.
        </p>

        <div class="debug-actions">
          <button
            type="button"
            class="btn ghost debug-btn"
            classList={{ active: active() === "all" }}
            onClick={() => run("all")}
          >
            run all
          </button>
        </div>

        <ul class="debug-method-list">
          <For each={SIMILARITY_METHODS}>
            {(m) => (
              <li class="debug-method-item">
                <div class="debug-method-row">
                  <button
                    type="button"
                    class="btn ghost debug-btn"
                    classList={{ active: active() === m.id }}
                    onClick={() => run(m.id)}
                  >
                    {m.label}
                  </button>
                  <button
                    type="button"
                    class="debug-explain-toggle"
                    classList={{ open: expanded() === m.id }}
                    aria-expanded={expanded() === m.id}
                    aria-label={`Explain ${m.label}`}
                    onClick={() => toggleExplain(m.id)}
                  >
                    {expanded() === m.id ? "▾" : "▸"}
                  </button>
                </div>
                <Show when={expanded() === m.id}>
                  <p class="debug-explain">{m.explanation}</p>
                </Show>
              </li>
            )}
          </For>
        </ul>

        <Show when={error()}>
          <p class="debug-error">{error()}</p>
        </Show>

        <Show when={rows().length > 0}>
          <table class="debug-table">
            <thead>
              <tr>
                <th>method</th>
                <th>similarity</th>
                <th>score</th>
              </tr>
            </thead>
            <tbody>
              <For each={rows()}>
                {(r) => (
                  <tr>
                    <td>{r.label}</td>
                    <td>{(r.similarity * 100).toFixed(1)}%</td>
                    <td>{r.score}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </Show>
    </section>
  );
}

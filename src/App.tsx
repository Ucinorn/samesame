import { createSignal, Show, For, onCleanup, lazy, Suspense } from "solid-js";
import { DrawingCanvas, type DrawingCanvasApi } from "./components/DrawingCanvas";
import { StampTray } from "./components/StampTray";
import { UpdateBanner } from "./components/UpdateBanner";
import { pickPrompt } from "./game/wordlists";
import { APP_VERSION } from "./version";
import { scoreDrawings, OFFICIAL_METHOD, type ScoreBreakdown } from "./game/scoring";
import {
  addScore,
  buildEntryFromRound,
  getTodayLeaderboard,
  type LeaderboardEntry,
} from "./game/leaderboard";
import "./App.css";

/** Only loaded under `vite` / `import.meta.env.DEV` — excluded from prod bundle */
const DebugMenu = import.meta.env.DEV
  ? lazy(() =>
      import("./components/DebugMenu").then((m) => ({ default: m.DebugMenu }))
    )
  : null;

type Phase = "ready" | "drawing" | "done";

const ROUND_SECONDS = 60;

export default function App() {
  const [phase, setPhase] = createSignal<Phase>("ready");
  const [prompt, setPrompt] = createSignal("");
  const [secondsLeft, setSecondsLeft] = createSignal(ROUND_SECONDS);
  const [result, setResult] = createSignal<ScoreBreakdown | null>(null);
  const [board, setBoard] = createSignal<LeaderboardEntry[]>(getTodayLeaderboard());
  const [name, setName] = createSignal("");
  const [saved, setSaved] = createSignal(false);

  let leftApi: DrawingCanvasApi | undefined;
  let rightApi: DrawingCanvasApi | undefined;
  let timerId: number | undefined;

  function clearTimer() {
    if (timerId !== undefined) {
      window.clearInterval(timerId);
      timerId = undefined;
    }
  }

  function getImages() {
    if (!leftApi || !rightApi) return null;
    return {
      left: leftApi.getImageData(),
      right: rightApi.getImageData(),
    };
  }

  function finish() {
    if (phase() !== "drawing") return;
    const remaining = secondsLeft();
    clearTimer();
    if (!leftApi || !rightApi) return;
    const breakdown = scoreDrawings(
      leftApi.getImageData(),
      rightApi.getImageData(),
      remaining,
      ROUND_SECONDS,
      OFFICIAL_METHOD
    );
    setResult(breakdown);
    setPhase("done");
    setSaved(false);
  }

  function start() {
    clearTimer();
    leftApi?.clear();
    rightApi?.clear();
    setPrompt(pickPrompt());
    setSecondsLeft(ROUND_SECONDS);
    setResult(null);
    setSaved(false);
    setPhase("drawing");

    let remaining = ROUND_SECONDS;
    timerId = window.setInterval(() => {
      remaining -= 1;
      setSecondsLeft(remaining);
      if (remaining <= 0) finish();
    }, 1000);
  }

  function saveScore() {
    const r = result();
    if (!r || saved()) return;
    if (!leftApi || !rightApi) return;
    const entry = buildEntryFromRound(
      name(),
      prompt(),
      r,
      leftApi.getImageData(),
      rightApi.getImageData()
    );
    setBoard(addScore(entry));
    setSaved(true);
  }

  onCleanup(clearTimer);

  const canvasesLive = () => phase() === "drawing" || phase() === "done";
  const canDraw = () => phase() === "drawing";

  return (
    <div class="app">
      <UpdateBanner />
      <header class="header">
        <h1 class="brand">SAMESAME</h1>
        <p class="tagline">draw it twice. make them match.</p>
      </header>

      <Show when={phase() === "ready"}>
        <section class="panel intro">
          <p>
            You get one minute. Draw the same thing in both boxes. Score is
            complexity × similarity × early-finish bonus — thin linework,
            voids, and skeleton branches count; solid blobs don&apos;t. The
            weaker of the two drawings sets complexity. Finish early for up to
            +75%.
          </p>
          <div class="intro-actions">
            <button type="button" class="btn" onClick={start}>
              start
            </button>
          </div>
        </section>
      </Show>

      <Show when={canvasesLive()}>
        <section class="hud">
          <div class="prompt">
            draw: <span>{prompt()}</span>
          </div>
          <div
            class="timer"
            classList={{ urgent: phase() === "drawing" && secondsLeft() <= 10 }}
          >
            {phase() === "drawing"
              ? `0:${String(secondsLeft()).padStart(2, "0")}`
              : "done"}
          </div>
        </section>

        <section class="canvases">
          <DrawingCanvas
            label="A"
            disabled={!canDraw()}
            ref={(api) => {
              leftApi = api;
            }}
          />
          <DrawingCanvas
            label="B"
            disabled={!canDraw()}
            ref={(api) => {
              rightApi = api;
            }}
          />
        </section>

        <Show when={canDraw()}>
          <StampTray
            disabled={!canDraw()}
            targets={() => [leftApi, rightApi]}
          />
        </Show>

        <Show when={phase() === "drawing"}>
          <div class="actions">
            <button type="button" class="btn ghost" onClick={finish}>
              finish early
            </button>
          </div>
        </Show>
      </Show>

      <Show when={phase() === "done" && result()}>
        {(r) => (
          <section class="panel results">
            <h2>score: {r().score}</h2>
            <ul class="breakdown">
              <li>voids: {r().voids}</li>
              <li>junctions: {r().junctions}</li>
              <li>thinness: {r().thinness.toFixed(2)}</li>
              <li>skel: {r().skeletonLengthNorm.toFixed(2)}</li>
              <li>complexity: {r().complexity.toFixed(1)}</li>
              <li>similarity: {(r().similarity * 100).toFixed(1)}%</li>
              <li>method: chamfer + blur</li>
              <li>early: ×{r().earlyMultiplier.toFixed(2)}</li>
            </ul>
            <div class="save-row">
              <input
                type="text"
                maxlength={12}
                placeholder="name"
                value={name()}
                onInput={(e) => setName(e.currentTarget.value)}
                disabled={saved()}
              />
              <button
                type="button"
                class="btn"
                onClick={saveScore}
                disabled={saved()}
              >
                {saved() ? "saved" : "save"}
              </button>
            </div>
            <button type="button" class="btn ghost" onClick={start}>
              play again
            </button>
          </section>
        )}
      </Show>

      {import.meta.env.DEV && DebugMenu ? (
        <Show when={canvasesLive()}>
          <Suspense>
            <DebugMenu getImages={getImages} />
          </Suspense>
        </Show>
      ) : null}

      <section class="panel leaderboard">
        <h2>today (this browser)</h2>
        <Show
          when={board().length > 0}
          fallback={<p class="empty">no scores yet</p>}
        >
          <ol class="lb-list">
            <For each={board()}>
              {(entry) => (
                <li class="lb-card">
                  <div class="lb-meta">
                    <span class="lb-name">{entry.name}</span>
                    <span class="lb-score">{entry.score}</span>
                  </div>
                  <div class="lb-prompt-line">
                    prompt: <span>{entry.prompt}</span>
                  </div>
                  <div class="lb-ascii">
                    <pre title="drawing A">{entry.drawings.a}</pre>
                    <pre title="drawing B">{entry.drawings.b}</pre>
                  </div>
                </li>
              )}
            </For>
          </ol>
        </Show>
      </section>

      <footer class="app-footer">
        <span>v{APP_VERSION}</span>
        <span> made from the brain of Ruby Muller</span>
      </footer>
    </div>
  );
}

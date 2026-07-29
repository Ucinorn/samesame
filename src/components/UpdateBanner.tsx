import { createSignal, onMount, Show } from "solid-js";
import { registerSW } from "virtual:pwa-register";

/**
 * Registers the service worker and shows a reload banner when a new
 * build (new hashed assets / new SW) is waiting to activate.
 */
export function UpdateBanner() {
  const [needRefresh, setNeedRefresh] = createSignal(false);
  let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;

  onMount(() => {
    updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
    });
  });

  function reload() {
    void updateSW?.(true);
  }

  return (
    <Show when={needRefresh()}>
      <div class="update-banner" role="status">
        <span>new version ready</span>
        <button type="button" class="btn" onClick={reload}>
          reload
        </button>
      </div>
    </Show>
  );
}

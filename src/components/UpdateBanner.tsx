import { createSignal, onMount, Show } from "solid-js";
import { registerSW } from "virtual:pwa-register";
import { APP_VERSION } from "../version";

/**
 * Registers the service worker and shows a reload banner when a new
 * build (new hashed assets / new SW) is waiting to activate.
 */
export function UpdateBanner() {
  const [needRefresh, setNeedRefresh] = createSignal(false);
  const [offlineReady, setOfflineReady] = createSignal(false);
  let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;

  onMount(() => {
    updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        setOfflineReady(true);
        window.setTimeout(() => setOfflineReady(false), 3200);
      },
    });
  });

  function reload() {
    void updateSW?.(true);
  }

  return (
    <>
      <Show when={needRefresh()}>
        <div class="update-banner" role="status">
          <span>new version ready</span>
          <button type="button" class="btn" onClick={reload}>
            reload
          </button>
        </div>
      </Show>
      <Show when={offlineReady() && !needRefresh()}>
        <div class="update-banner ready" role="status">
          <span>ready offline</span>
        </div>
      </Show>
    </>
  );
}

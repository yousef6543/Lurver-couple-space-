let ytApiPromise: Promise<void> | null = null;

/**
 * Shared singleton loader for the official YouTube IFrame Player API.
 * Safe for multiple components to await concurrently without overwriting
 * `window.onYouTubeIframeAPIReady`.
 */
export function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const finish = () => {
      if (window.YT && window.YT.Player) {
        resolve();
        return true;
      }
      return false;
    };

    if (finish()) return;

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevCallback?.();
      } catch {
        // Ignore downstream hook errors
      }
      resolve();
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame Player API'));
      };
      document.head.appendChild(tag);
    }

    // Fallback poll in case the script already finished loading before callback attached
    let attempts = 0;
    const poll = window.setInterval(() => {
      attempts += 1;
      if (finish()) {
        window.clearInterval(poll);
      } else if (attempts > 80) {
        window.clearInterval(poll);
      }
    }, 150);
  });

  return ytApiPromise;
}

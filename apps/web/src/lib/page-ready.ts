/**
 * Marks the page ready for tools that look at it, such as the verify-ui sweep: `data-ready="true"`
 * on <html> once React has hydrated (so clicks work) and every live part holding it has its first
 * data. A tool then waits for the marker instead of guessing from network traffic, which never
 * goes quiet while the friend-event stream is open.
 */
let holds = 0;
let hydrated = false;

function update(root: HTMLElement) {
  if (hydrated && holds === 0) root.dataset.ready = "true";
  else delete root.dataset.ready;
}

/** Called once, by `<PageReady>`, after the first render has hydrated. */
export function markHydrated(root: HTMLElement = document.documentElement) {
  hydrated = true;
  update(root);
}

/**
 * Keeps the page from counting as ready until the returned function is called (by a part waiting
 * for its first data). Calling it twice releases once.
 */
export function holdPageReady(root: HTMLElement = document.documentElement): () => void {
  holds++;
  update(root);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds--;
    update(root);
  };
}

/** For tests: back to a page that hasn't hydrated. */
export function resetPageReady() {
  holds = 0;
  hydrated = false;
}

/**
 * Same-page `#` link clicks glide to their target, or jump under reduced motion. Not CSS
 * `scroll-behavior`, which would also animate Back and Forward. Returns the cleanup.
 */
export function smoothAnchors(doc: Document = document): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href^='#']");
    const id = link?.getAttribute("href")?.slice(1);
    const target = link && id ? doc.getElementById(decoded(id)) : null;
    const win = doc.defaultView;
    if (!link || !target || !win) return;
    const reduce = win.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Handled here even when it jumps: Next's <Link> ignores a link to the hash you're already on.
    event.preventDefault();
    // As the browser does: following the link you're already on adds no history entry.
    if (win.location.hash === link.hash) win.history.replaceState(win.history.state, "", link.hash);
    else win.history.pushState(win.history.state, "", link.hash);
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    // What the browser does for a fragment link: Tab then continues from the target.
    if (!target.hasAttribute("tabindex") && target.tabIndex < 0) {
      target.setAttribute("tabindex", "-1");
      target.setAttribute("data-anchor-target", "");
    }
    target.focus({ preventScroll: true });
  };
  // Capture, so it runs before Next's <Link>, which skips a click already handled.
  doc.addEventListener("click", onClick, true);
  return () => doc.removeEventListener("click", onClick, true);
}

function decoded(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

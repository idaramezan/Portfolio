const entryKey = "aedaScrollEntry";

function currentUrl() {
  return new URL(window.location.href);
}

function anchorFor(url: URL) {
  if (!url.hash) return null;
  try {
    const id = decodeURIComponent(url.hash.slice(1));
    return document.getElementById(id) || document.getElementsByName(id)[0];
  } catch {
    return null;
  }
}

export function installNavigationScroll() {
  history.scrollRestoration = "manual";
  const positions = new Map<string, { left: number; top: number }>();
  let url = currentUrl();
  let entry: string;
  let writingEntry = false;
  let cancelPending = () => {};

  function setEntry(id = crypto.randomUUID()) {
    writingEntry = true;
    try {
      history.replaceState({ ...history.state, [entryKey]: id }, "");
    } finally {
      writingEntry = false;
    }
    return id;
  }

  entry = history.state?.[entryKey] || setEntry();
  const position = () => ({ left: window.scrollX, top: window.scrollY });

  function scrollToDestination(saved?: { left: number; top: number }) {
    cancelPending();
    const targetUrl = url;
    const destination = saved ?? { left: 0, top: 0 };
    window.scrollTo({ ...destination, behavior: "instant" });
    if (!saved && !targetUrl.hash) return;

    // A previous catalog position or an anchor may only become reachable after data loads.
    const apply = () => {
      if (!saved) {
        const anchor = anchorFor(targetUrl);
        if (!anchor) return;
        anchor.scrollIntoView({ behavior: "instant" });
      } else {
        window.scrollTo({ ...saved, behavior: "instant" });
        if (Math.abs(window.scrollY - saved.top) > 1) return;
      }
      cancelPending();
    };
    const observer = new ResizeObserver(apply);
    observer.observe(document.body);
    const mutation = new MutationObserver(apply);
    mutation.observe(document.body, { subtree: true, childList: true });
    const timer = window.setTimeout(() => cancelPending(), 4000);
    const inputEvents = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    cancelPending = () => {
      observer.disconnect();
      mutation.disconnect();
      window.clearTimeout(timer);
      inputEvents.forEach((event) => window.removeEventListener(event, cancelPending));
    };
    inputEvents.forEach((event) => window.addEventListener(event, cancelPending));
    // Let Wouter commit the destination before resolving its anchor.
    window.requestAnimationFrame(() => {
      if (url === targetUrl) apply();
    });
  }

  function navigate(event: Event) {
    if (writingEntry) return;
    const next = currentUrl();
    const traversal = event.type === "popstate";
    // Native fragment navigations can also emit hashchange after popstate.
    if (event.type === "hashchange" && next.href === url.href) return;
    positions.set(entry, position());
    const previousEntry = entry;
    const pageChanged = next.pathname !== url.pathname;
    const anchorChanged = next.hash !== url.hash;
    url = next;
    entry = traversal
      ? history.state?.[entryKey] || setEntry()
      : event.type === "replaceState" ? setEntry(previousEntry) : setEntry();

    cancelPending();
    if (pageChanged) {
      scrollToDestination(traversal ? positions.get(entry) : undefined);
    } else if (anchorChanged && (next.hash || traversal)) {
      scrollToDestination(traversal ? positions.get(entry) : undefined);
    }
  }

  for (const event of ["pushState", "replaceState", "popstate", "hashchange"])
    window.addEventListener(event, navigate);

  if (url.hash) scrollToDestination();
}

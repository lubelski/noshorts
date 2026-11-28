(() => {
  "use strict";
  // Marks YouTube controls by what they do, read from the data YouTube's own
  // components render from, instead of by their English labels. CSS hides
  // the marked elements (see hide-shorts.css).
  //
  // This script runs in the page's main world because that data lives on
  // element properties (el.data), which isolated content scripts cannot see.
  // It only reads that data and sets one DOM attribute.
  const marker = "data-noshorts-hide";
  const candidates = [
    "button-view-model",
    "ytd-button-renderer",
    "ytd-menu-service-item-renderer",
    "ytd-menu-navigation-item-renderer",
  ].join(", ");
  let queued = false;

  function panelOf(data) {
    for (const command of [data.onTap?.innertubeCommand, data.command, data.serviceEndpoint, data.navigationEndpoint]) {
      const panel = command?.showEngagementPanelEndpoint?.panelIdentifier;
      if (panel) return panel;
    }
    return "";
  }

  // Ask (YouTube's AI chat): the spark icon, or anything that opens the
  // "youchat" panel.
  const isAsk = data =>
    data.iconName === "SPARK" || data.icon?.iconType === "SPARK" || /youchat/i.test(panelOf(data));

  // Create (upload / go live) in the masthead uses the plus icon.
  const isCreate = (element, data) =>
    data.icon?.iconType === "ADD" && !!element.closest("ytd-masthead");

  // Hide the wrapper too, so the empty slot does not keep its margin.
  const target = element =>
    element.parentElement?.localName === "yt-button-view-model" ? element.parentElement : element;

  function update() {
    queued = false;
    const hidden = new Set();
    for (const element of document.querySelectorAll(candidates)) {
      const data = element.data;
      if (!data || typeof data !== "object") continue;
      if (isAsk(data) || isCreate(element, data)) hidden.add(target(element));
    }
    // Clear stale markers: YouTube recycles elements with new data.
    for (const element of document.querySelectorAll("[" + marker + "]")) {
      if (!hidden.has(element)) element.removeAttribute(marker);
    }
    for (const element of hidden) {
      if (!element.hasAttribute(marker)) element.setAttribute(marker, "");
    }
  }
  function schedule() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }
  // Observe content, not attributes, so our own markers cannot trigger a loop.
  // Components re-render their children when their data changes, so this also
  // catches recycled elements.
  new MutationObserver(schedule).observe(document, { childList: true, subtree: true });
  document.addEventListener("yt-navigate-finish", schedule);
  schedule();
})();

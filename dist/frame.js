"use strict";
(() => {
  // src/frame.ts
  addEventListener("message", (e) => {
    if (e.source !== parent || typeof e.data?.html !== "string") return;
    document.open();
    document.write(e.data.html);
    document.close();
  }, { once: true });
  parent.postMessage({ type: "ready" }, "*");
})();

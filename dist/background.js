"use strict";
(() => {
  // src/background.ts
  var show = (address) => {
    void chrome.tabs.create({ url: chrome.runtime.getURL("viewer.html") + (address ? "#" + address : "") });
  };
  chrome.action.onClicked.addListener(() => show());
  chrome.omnibox.onInputEntered.addListener((t) => show(t.trim()));
})();

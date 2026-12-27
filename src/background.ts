const show = (address?: string): void => { void chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') + (address ? '#' + address : '') }); };
chrome.action.onClicked.addListener(() => show());
// 在浏览器地址栏输入：qcc 空格 地址
chrome.omnibox.onInputEntered.addListener((t) => show(t.trim()));

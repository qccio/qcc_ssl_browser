// 隔离框架：等外层送来完整的 HTML，写入一次。换页时外层重新载入整个框架。
addEventListener('message', (e) => {
  if (e.source !== parent || typeof e.data?.html !== 'string') return;
  document.open(); document.write(e.data.html); document.close();
}, { once: true });
parent.postMessage({ type: 'ready' }, '*');

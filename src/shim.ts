// 在网页自己的脚本之前运行：把点击链接、fetch、后来加入的图片交给外层经 QCC-SSL 处理。
// __PATH__ 由外层换成当前页面的路径。
interface Pending { ok: (v: any) => void; no: (e: Error) => void }
(() => {
  const path: string = (window as any).__QCC_PATH__, top = window.parent, wait = new Map<number, Pending>();
  let seq = 0;
  const ask = (m: Record<string, unknown>): Promise<any> => new Promise((ok, no) => { const id = ++seq; wait.set(id, { ok, no }); top.postMessage({ ...m, id }, '*'); });
  window.addEventListener('message', (e) => {
    if (e.source !== top || !e.data || !wait.has(e.data.id)) return;
    const w = wait.get(e.data.id)!;
    wait.delete(e.data.id);
    if (e.data.error) w.no(new TypeError(e.data.error)); else w.ok(e.data);
  });
  // 隔离框架里没有 localStorage；给一份只在本页有效的，避免网页脚本报错
  for (const n of ['localStorage', 'sessionStorage']) {
    const m = new Map<string, string>();
    Object.defineProperty(window, n, { configurable: true, value: { getItem: (k: string) => m.get(String(k)) ?? null, setItem: (k: string, v: string) => { m.set(String(k), String(v)); top.postMessage({ type: 'store', area: n, key: String(k), value: String(v) }, '*'); }, removeItem: (k: string) => { m.delete(String(k)); }, clear: () => m.clear(), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } } });
    for (const [k, v] of Object.entries(((window as any).__QCC_STORE__?.[n] ?? {}) as Record<string, string>)) m.set(k, v);
  }
  const url = (r: string): string => new URL(r, 'http://qcc-site.invalid' + path).href;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const raw = input instanceof Request ? input.url : String(input);
    if (/^(data|blob):/.test(raw)) throw new TypeError('not supported');
    const body = init?.body == null ? undefined : new Uint8Array(await new Response(init.body).arrayBuffer()), headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => { headers[k] = v; });
    const r = await ask({ type: 'fetch', url: input instanceof Request ? raw : url(raw), method: init?.method ?? 'GET', headers, body });
    return new Response([204, 304].includes(r.status) ? null : r.body, { status: r.status, headers: r.headers });
  };
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]');
    if (!a || e.defaultPrevented) return;
    const h = a.getAttribute('href')!;
    if (/^javascript:/i.test(h)) return;
    e.preventDefault();
    if (h.startsWith('#')) { const t = h === '#' ? document.documentElement : document.getElementById(decodeURIComponent(h.slice(1))); t?.scrollIntoView({ behavior: 'smooth' }); return; }
    top.postMessage({ type: 'go', url: url(h), tab: e.ctrlKey || e.metaKey, download: a.hasAttribute('download') }, '*');
  });
  document.addEventListener('submit', (e) => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const f = e.target as HTMLFormElement, q = new URLSearchParams(new FormData(f) as any).toString(), to = f.getAttribute('action') || path;
    if ((f.getAttribute('method') ?? 'get').toLowerCase() === 'get') top.postMessage({ type: 'go', url: url(to.split('?')[0] + '?' + q) }, '*');
    else top.postMessage({ type: 'note', text: 'form-post' }, '*');
  });
  new MutationObserver((l) => {
    const fix = (e: Element): void => { const s = e.getAttribute('src'); if (s && !/^(data|blob):/i.test(s)) { e.removeAttribute('src'); ask({ type: 'image', url: url(s) }).then((r) => e.setAttribute('src', r.data), () => {}); } };
    for (const m of l) {
      if (m.type === 'attributes') fix(m.target as Element);
      m.addedNodes.forEach((n) => { if (n instanceof Element) { if (n.matches('img')) fix(n); n.querySelectorAll('img').forEach(fix); } });
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  window.addEventListener('DOMContentLoaded', () => { top.postMessage({ type: 'title', text: document.title }, '*'); const t: string = (window as any).__QCC_HASH__; if (t) document.getElementById(t)?.scrollIntoView(); });
})();

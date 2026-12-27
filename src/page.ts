// 把一个网页和它用到的样式、脚本、图片都经 QCC-SSL 取回，合成一份完整的 HTML，交给隔离的框架显示。
// 框架没有任何网络权限：网页里的脚本不能绕过 QCC-SSL 访问外部，也碰不到浏览器里的其他网站。
import { b64 } from './qssl.ts';
import type { Reply, Site } from './site.ts';

/** 只用于计算相对路径，不会真的访问。 */
export const BASE = 'http://qcc-site.invalid';
const dec = new TextDecoder();

export const local = (ref: string, base: string): string | null => {
  try { const u = new URL(ref, base); return u.origin === BASE ? u.pathname + u.search : null; } catch { return null; }
};
const dataUrl = (r: Reply): string => `data:${r.type};base64,${b64(r.body)}`;

export class Loader {
  private cache = new Map<string, Promise<Reply>>();
  /** 没有取到或被阻止的资源。 */
  problems: string[] = [];
  constructor(readonly site: Site) {}

  get(path: string): Promise<Reply> {
    let p = this.cache.get(path);
    if (!p) { p = this.site.request(path); this.cache.set(path, p); p.catch(() => this.cache.delete(path)); }
    return p;
  }
  async asset(ref: string, base: string): Promise<Reply | null> {
    if (/^(data|blob|about|javascript):/i.test(ref) || ref.startsWith('#') || !ref.trim()) return null;
    const path = local(ref, base);
    try {
      if (!path) throw 0;
      const r = await this.get(path);
      if (r.status === 200) return r;
    } catch { /* 记录后继续：一张图片取不到不影响整页 */ }
    this.problems.push(path ?? ref);
    return null;
  }
  async image(ref: string, base: string): Promise<string | null> { const r = await this.asset(ref, base); return r && /^(image|font|audio|video)\//.test(r.type) ? dataUrl(r) : null; }

  /** 样式里的 @import 与 url(...)。 */
  async css(text: string, base: string, depth = 0): Promise<string> {
    if (depth < 4) text = await replace(text, /@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g, async (m) => {
      const r = await this.asset(m[1], base);
      if (!r) return '';
      const t = await this.css(dec.decode(r.body), new URL(m[1], base).href, depth + 1);
      return m[2].trim() ? `@media ${m[2].trim()}{${t}}` : t;
    });
    return replace(text, /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)/g, async (m) => {
      const ref = m[1] ?? m[2] ?? m[3];
      if (/^data:/i.test(ref) || ref.startsWith('#')) return m[0];
      const r = await this.asset(ref, base);
      return r ? `url("${dataUrl(r)}")` : 'url("data:,")';
    });
  }

  async html(source: string, path: string, shim: string): Promise<string> {
    const doc = new DOMParser().parseFromString(source, 'text/html'), base = new URL(doc.querySelector('base[href]')?.getAttribute('href') ?? '', BASE + path).href, jobs: Promise<void>[] = [];
    const each = (sel: string, f: (e: Element) => Promise<void>): void => doc.querySelectorAll(sel).forEach((e) => { jobs.push(f(e)); });
    doc.querySelectorAll('base,meta[http-equiv],link[rel~=preload],link[rel~=modulepreload],link[rel~=prefetch],link[rel~=preconnect],link[rel~=dns-prefetch],link[rel~=manifest]').forEach((e) => e.remove());
    each('link[rel~=stylesheet][href]', async (e) => {
      const ref = e.getAttribute('href')!, r = await this.asset(ref, base), s = doc.createElement('style');
      if (r) s.textContent = (await this.css(dec.decode(r.body), new URL(ref, base).href)).replace(/<\/style/gi, '<\\/style');
      if (e.hasAttribute('media')) s.setAttribute('media', e.getAttribute('media')!);
      e.replaceWith(s);
    });
    each('link[rel~=icon],link[rel=apple-touch-icon]', async (e) => e.remove());
    each('style', async (e) => { e.textContent = await this.css(e.textContent ?? '', base); });
    each('[style*="url("]', async (e) => e.setAttribute('style', await this.css(e.getAttribute('style')!, base)));
    each('script[src]', async (e) => {
      const r = await this.asset(e.getAttribute('src')!, base);
      // data: 地址保留原来的先后次序与 defer / async 的含义
      if (r) e.setAttribute('src', `data:text/javascript;charset=utf-8;base64,${b64(r.body)}`); else e.removeAttribute('src');
      e.removeAttribute('integrity'); e.removeAttribute('crossorigin');
    });
    each('img[src],source[src],video[src],audio[src],video[poster],image[href]', async (e) => {
      for (const a of ['src', 'poster', 'href']) if (e.hasAttribute(a) && !/^data:/i.test(e.getAttribute(a)!)) { const u = await this.image(e.getAttribute(a)!, base); if (u) e.setAttribute(a, u); else e.removeAttribute(a); }
      e.removeAttribute('srcset');
    });
    each('source[srcset]', async (e) => e.remove());
    each('iframe,object,embed', async (e) => { this.problems.push(e.getAttribute('src') ?? e.tagName); e.remove(); });
    await Promise.all(jobs);
    const s = doc.createElement('script');
    s.textContent = shim;
    doc.head.prepend(s);
    return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  }
}

async function replace(s: string, re: RegExp, f: (m: RegExpMatchArray) => Promise<string>): Promise<string> {
  const ms = [...s.matchAll(re)], rs = await Promise.all(ms.map(f));
  let o = '', p = 0;
  ms.forEach((m, i) => { o += s.slice(p, m.index) + rs[i]; p = m.index! + m[0].length; });
  return o + s.slice(p);
}

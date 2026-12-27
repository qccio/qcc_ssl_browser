// 一个网站：地址解析、连接复用、HTTP 请求。
import { DOMAINS } from './config.ts';
import { concat, Conn, QError } from './qssl.ts';

/** name 非空 = 链上名字（safe.qccio），此时 host / port / node 由链上名单决定；alias = 用户输入的互联网域名。 */
export interface Address { host: string; port: number; node: string; path: string; name: string; alias: string }

/** httpqs://<nodeId>@<主机>:<端口>/<路径>，或 httpqs://<名字>.<tag>/<路径>。没有写 nodeId 时 node 为空。 */
export function parseAddress(s: string): Address | null {
  const m = /^(?:httpqs:\/\/)?(?:(Q[1-9A-HJ-NP-Za-km-z]{30,36})@)?(\[[0-9a-fA-F:.]+\]|[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)(?::(\d{1,5}))?(\/[^\s]*)?$/.exec(s.trim());
  if (!m) return null;
  const host = m[2].toLowerCase(), path = m[4] ?? '/', port = m[3] ? Number(m[3]) : 8443;
  if (!m[1] && !m[3] && !host.startsWith('[') && !/^[\d.]+$/.test(host)) {
    const p = host.split('.');
    if (p.length === 2) return { host: '', port: 0, node: '', path, name: host, alias: '' };
    const tag = DOMAINS[p.slice(1).join('.')];
    if (tag) return { host: '', port: 0, node: '', path, name: `${p[0]}.${tag}`, alias: host };
    return null;
  }
  return port < 1 || port > 65535 ? null : { host, port, node: m[1] ?? '', path, name: '', alias: '' };
}
export const formatAddress = (a: Address): string => a.name ? `httpqs://${a.alias || a.name}${a.path}` : `httpqs://${a.node ? a.node + '@' : ''}${a.host}:${a.port}${a.path}`;

export interface Reply { status: number; headers: Map<string, string>; body: Uint8Array<ArrayBuffer>; type: string }

const MAX_BODY = 300 * 1024 * 1024;
const ascii = new TextEncoder(), latin = new TextDecoder('latin1');

export class Site {
  private conn?: Conn;
  private opening?: Promise<Conn>;
  bytes = 0;
  connectMs = 0;
  constructor(readonly host: string, readonly port: number, readonly node: string, private vhost = '') {}

  /** 断开后下次请求自动重连，每次都重新核对身份。 */
  async connect(): Promise<Conn> {
    if (this.conn && !this.conn.closed) return this.conn;
    this.opening ??= (async () => {
      const t = performance.now();
      try { this.conn = await Conn.connect(this.host, this.port, this.node); this.connectMs = Math.round(performance.now() - t); return this.conn; } finally { this.opening = undefined; }
    })();
    return this.opening;
  }
  close(): void { this.conn?.close(); }

  async request(path: string, init: { method?: string; headers?: Record<string, string>; body?: Uint8Array } = {}, progress?: (n: number, total: number) => void): Promise<Reply> {
    const method = init.method ?? 'GET';
    if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE)$/.test(method) || !/^\/[\x21-\x7e]*$/.test(path)) throw new QError(5, 'bad request');
    const s = await (await this.connect()).open({ kind: 'http' });
    try {
      let head = `${method} ${path} HTTP/1.1\r\nHost: ${this.vhost || `${this.host}:${this.port}`}\r\nAccept: */*\r\nAccept-Language: ${navigator.language}\r\nUser-Agent: ${navigator.userAgent}\r\n`;
      for (const [k, v] of Object.entries(init.headers ?? {})) if (/^(content-type|accept|x-[a-z0-9-]+)$/i.test(k) && !/[\r\n\0]/.test(v)) head += `${k}: ${v}\r\n`;
      if (init.body) head += `Content-Length: ${init.body.length}\r\n`;
      await s.write(ascii.encode(head + '\r\n'));
      if (init.body) await s.write(init.body);
      s.eof();
      const parts: Uint8Array[] = [];
      let n = 0, total = 0;
      for (let b; (b = await s.read());) {
        parts.push(b); n += b.length; this.bytes += b.length;
        if (n > MAX_BODY) throw new QError(15, 'response too large');
        if (!total) { const m = /\r\ncontent-length:[ \t]*(\d+)/i.exec(latin.decode(parts[0])); total = m ? Number(m[1]) : -1; }
        progress?.(n, total);
      }
      return decode(concat(...parts), method === 'HEAD');
    } finally { s.reset(); }
  }
}

function decode(raw: Uint8Array<ArrayBuffer>, noBody: boolean): Reply {
  let e = -1;
  for (let i = 0; i + 3 < raw.length && i < 65536; i++) if (raw[i] === 13 && raw[i + 1] === 10 && raw[i + 2] === 13 && raw[i + 3] === 10) { e = i; break; }
  const lines = e < 0 ? [] : latin.decode(raw.subarray(0, e)).split('\r\n'), m = /^HTTP\/1\.[01] (\d{3})/.exec(lines[0] ?? '');
  if (!m) throw new QError(17, 'bad response');
  const headers = new Map<string, string>();
  for (const l of lines.slice(1)) { const p = l.indexOf(':'); if (p > 0) headers.set(l.slice(0, p).toLowerCase(), l.slice(p + 1).trim()); }
  let body = raw.slice(e + 4);
  if (noBody) body = new Uint8Array(0);
  else if (/chunked/i.test(headers.get('transfer-encoding') ?? '')) body = unchunk(body);
  else if (headers.has('content-length') && Number(headers.get('content-length')) !== body.length) throw new QError(17, 'incomplete response');
  return { status: Number(m[1]), headers, body, type: (headers.get('content-type') ?? 'application/octet-stream').split(';')[0].trim().toLowerCase() };
}

function unchunk(b: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const out: Uint8Array[] = [];
  for (let p = 0; ;) {
    let q = p;
    while (q < b.length && b[q] !== 13) q++;
    const size = latin.decode(b.subarray(p, q)).split(';')[0].trim(), n = /^[0-9a-f]{1,8}$/i.test(size) ? parseInt(size, 16) : -1;
    if (n < 0 || q + 2 + n > b.length) throw new QError(17, 'incomplete response');
    if (n === 0) return concat(...out);
    out.push(b.subarray(q + 2, q + 2 + n));
    p = q + 2 + n + 2;
  }
}

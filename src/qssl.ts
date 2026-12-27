// qssl-stream/1 客户端：与 Java qcc.gateway.link、Dart lib/net/qssl.dart 使用同一格式。
// WebSocket 只负责搬运字节；身份核对（ML-DSA-87）、密钥交换（ML-KEM-1024）、加密（AES-256-GCM）全部在这里完成。
import { hmac } from './vendor/hashes/hmac.ts';
import { sha3_256 } from './vendor/hashes/sha3.ts';
import { ml_dsa87 } from './vendor/post-quantum/ml-dsa.ts';
import { ml_kem1024 } from './vendor/post-quantum/ml-kem.ts';

type Bytes = Uint8Array<ArrayBuffer>;

/** code 见协议规范；0 = 网络问题。 */
export class QError extends Error {
  constructor(readonly code: number, message: string) { super(message); }
}

const MAGIC = 'QSSL1', SUITE = 'QSSL1-MLKEM1024-MLDSA87-AES256GCM-SHA3256';
const CLIENT_HELLO = 1, SERVER_HELLO = 2, RECORD = 0x10, ERROR = 0x7f;
const OPEN = 1, OPENED = 2, RESET = 3, DATA = 4, EOF = 5, WINDOW = 6, CTRL = 7, PING = 0x10, PONG = 0x11, REKEY = 0x12, GOAWAY = 0x13, AUTH = 0x14, AUTH_OK = 0x15;
const MAX_DATA = 32 * 1024, MAX_JSON = 64 * 1024, WIN = 256 * 1024, MAX_WIN = 4 << 20, MAX_OUTER = 1 + 25 + 32 + 7 + MAX_JSON + 0xffff + 16;

const utf8 = new TextEncoder(), text = new TextDecoder();
const u32 = (n: number): Bytes => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
export function concat(...a: Uint8Array[]): Bytes {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let p = 0;
  for (const x of a) { o.set(x, p); p += x.length; }
  return o;
}
const lp = (b: Uint8Array | string): Bytes => { const x = typeof b === 'string' ? utf8.encode(b) : b; return concat(u32(x.length), x); };
const equal = (a: Uint8Array, b: Uint8Array): boolean => { let d = a.length ^ b.length; for (let i = 0; i < a.length && i < b.length; i++) d |= a[i] ^ b[i]; return d === 0; };
export function b64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
const b64u = (b: Uint8Array): string => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string): Bytes => {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new QError(14, 'bad base64url');
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
};
const json = (o: unknown): Bytes => utf8.encode(JSON.stringify(o));
const parse = (b: Uint8Array): Record<string, any> => {
  try { const o = JSON.parse(text.decode(b)); if (o && typeof o === 'object') return o; } catch { /* 下面统一报错 */ }
  throw new QError(14, 'bad JSON');
};
const errorOf = (m: Record<string, any>): QError => new QError(typeof m.error === 'number' ? m.error : 14, String(m.message ?? m.name ?? 'refused'));

/** QCC 地址 = Base58(0x3A ‖ SHA3(公钥)[0..20) ‖ 校验 4 字节) */
export function addressOf(pk: Uint8Array): string {
  const abc = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const p = concat(new Uint8Array([0x3a]), sha3_256(pk).subarray(0, 20)), raw = concat(p, sha3_256(sha3_256(p)).subarray(0, 4));
  let n = 0n, s = '';
  for (const b of raw) n = (n << 8n) | BigInt(b);
  while (n > 0n) { s = abc[Number(n % 58n)] + s; n /= 58n; }
  return s;
}

export function expand(prk: Uint8Array, label: string, n: number): Bytes {
  let t: Uint8Array = new Uint8Array(0), out = new Uint8Array(0);
  for (let i = 1; out.length < n; i++) { t = hmac(sha3_256, prk, concat(t, utf8.encode(label), new Uint8Array([i]))); out = concat(out, t); }
  return out.slice(0, n);
}
const finished = (key: Uint8Array, th: Uint8Array): Uint8Array => hmac(sha3_256, key, concat(utf8.encode('QSSL1 stream finished'), th));

/** ClientHello 与 ServerHello 核对：两种承载（WebSocket 流、HTTP）共用。 */
export function helloClient(nodeId: string): { hello: string; finish: (j: Record<string, any>) => { sid: Bytes; th: Uint8Array; ss: Uint8Array } } {
  const k = ml_kem1024.keygen(), cr = crypto.getRandomValues(new Uint8Array(32));
  return {
    hello: JSON.stringify({ v: MAGIC, suite: SUITE, cr: b64u(cr), id: nodeId, idType: 'node', ek: b64u(k.publicKey) }),
    finish(j) {
      const f = (n: string, len: number): Bytes => { const b = typeof j[n] === 'string' ? unb64u(j[n]) : new Uint8Array(0); if (b.length !== len) throw new QError(14, 'bad field ' + n); return b; };
      const sr = f('sr', 32), sid = f('sid', 16), ct = f('ct', 1568), pk = f('pk', 2592), sig = f('sig', 4627);
      if (j.addr !== nodeId || addressOf(pk) !== nodeId) throw new QError(3, 'identity mismatch');
      const th = sha3_256(concat(utf8.encode('QSSL1 transcript'), lp(MAGIC), lp(SUITE), cr, lp(nodeId), lp('node'), lp(k.publicKey), sr, sid, lp(ct), lp(nodeId), lp(pk), new Uint8Array([j.public === true ? 1 : 0]), lp(String(j.ref ?? ''))));
      if (!ml_dsa87.verify(sig, concat(utf8.encode('QSSL1 server signature'), th), pk)) throw new QError(3, 'bad signature');
      const ss = ml_kem1024.decapsulate(ct, k.secretKey);
      k.secretKey.fill(0);
      return { sid, th, ss };
    },
  };
}

const u64 = (n: number): Bytes => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
async function gcm(key: Bytes, iv: Bytes, sid: Uint8Array, dir: number, seq: number, flags: number): Promise<[CryptoKey, AesGcmParams]> {
  const n = iv.slice(), s = u64(seq);
  for (let i = 0; i < 8; i++) n[4 + i] ^= s[i];
  return [await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt', 'decrypt']), { name: 'AES-GCM', iv: n, additionalData: concat(utf8.encode('QSSL1 record'), sid, new Uint8Array([dir]), s, new Uint8Array([flags])) }];
}
/** 单条记录（HTTP 承载）：sid ‖ seq ‖ flags ‖ [cf] ‖ 密文。 */
export async function sealRecord(key: Bytes, iv: Bytes, sid: Uint8Array, dir: number, seq: number, plain: Bytes, cf?: Uint8Array): Promise<Bytes> {
  const [k, p] = await gcm(key, iv, sid, dir, seq, cf ? 1 : 0);
  return concat(sid, u64(seq), new Uint8Array([cf ? 1 : 0]), cf ?? new Uint8Array(0), new Uint8Array(await crypto.subtle.encrypt(p, k, plain)));
}
export async function openRecord(key: Bytes, iv: Bytes, sid: Uint8Array, dir: number, seq: number, w: Bytes): Promise<Bytes> {
  if (w.length < 41 || !equal(w.subarray(0, 16), sid) || !equal(w.subarray(16, 24), u64(seq)) || w[24] !== 0) throw new QError(14, 'bad record');
  const [k, p] = await gcm(key, iv, sid, dir, seq, 0);
  try { return new Uint8Array(await crypto.subtle.decrypt(p, k, w.subarray(25))); } catch { throw new QError(14, 'decryption failed'); }
}

interface Frame { type: number; stream: number; payload: Bytes }

/** 一个方向的加密状态：序号严格 0,1,2…；REKEY 之后换下一把密钥。 */
class Direction {
  private seq = 0;
  private records = 0;
  private bytes = 0;
  private since = Date.now();
  private key?: CryptoKey;
  private iv: Bytes = new Uint8Array(12);
  constructor(private sid: Uint8Array, private dir: number, private secret: Uint8Array) {}

  get needRekey(): boolean { return this.records >= 900_000 || this.bytes >= 900 * 1024 * 1024 || Date.now() - this.since >= 50 * 60_000; }

  private async cipher(): Promise<CryptoKey> {
    if (!this.key) {
      const k = expand(this.secret, 'QSSL1 stream key', 32);
      this.key = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt', 'decrypt']);
      k.fill(0);
      this.iv = expand(this.secret, 'QSSL1 stream iv', 12);
    }
    return this.key;
  }
  private params(flags: number): AesGcmParams {
    const s = new Uint8Array(8);
    new DataView(s.buffer).setBigUint64(0, BigInt(this.seq));
    const n = this.iv.slice();
    for (let i = 0; i < 8; i++) n[4 + i] ^= s[i];
    return { name: 'AES-GCM', iv: n, additionalData: concat(utf8.encode('QSSL1 record'), this.sid, new Uint8Array([this.dir]), s, new Uint8Array([flags])) };
  }
  private advance(type: number, n: number): void {
    this.seq++; this.records++; this.bytes += n;
    if (type !== REKEY) return;
    const next = expand(this.secret, 'QSSL1 stream next', 32);
    this.secret.fill(0);
    this.secret = next; this.key = undefined; this.records = this.bytes = 0; this.since = Date.now();
  }

  async seal(type: number, stream: number, payload: Uint8Array, cf?: Uint8Array): Promise<Bytes> {
    const k = await this.cipher(), flags = cf ? 1 : 0, s = new Uint8Array(8);
    new DataView(s.buffer).setBigUint64(0, BigInt(this.seq));
    const plain = concat(new Uint8Array([type]), u32(stream), new Uint8Array(2), payload);
    const ct = new Uint8Array(await crypto.subtle.encrypt(this.params(flags), k, plain));
    this.advance(type, plain.length);
    return outer(RECORD, concat(this.sid, s, new Uint8Array([flags]), cf ?? new Uint8Array(0), ct));
  }

  async open(w: Bytes, cf?: Uint8Array): Promise<Frame> {
    const k = await this.cipher(), first = this.seq === 0, p = first ? 57 : 25;
    if (w.length < p + 16 || !equal(w.subarray(0, 16), this.sid) || new DataView(w.buffer, w.byteOffset).getBigUint64(16) !== BigInt(this.seq) || w[24] !== (first ? 1 : 0)) throw new QError(14, 'record out of order');
    if (first && (!cf || !equal(w.subarray(25, 57), cf))) throw new QError(14, 'finished mismatch');
    if (this.records >= 1 << 20 || this.bytes >= 1 << 30) throw new QError(14, 'peer did not rekey');
    let x: Bytes;
    try { x = new Uint8Array(await crypto.subtle.decrypt(this.params(w[24]), k, w.subarray(p))); } catch { throw new QError(14, 'decryption failed'); }
    const d = new DataView(x.buffer), type = x[0], pad = x.length < 7 ? 1e9 : d.getUint16(5), n = x.length - 7 - pad;
    if (n < 0 || n > (type === DATA ? MAX_DATA : MAX_JSON) || x.subarray(x.length - pad).some((b) => b !== 0)) throw new QError(14, 'bad frame');
    this.advance(type, x.length);
    return { type, stream: d.getUint32(1), payload: x.subarray(7, 7 + n) as Bytes };
  }
}

const outer = (type: number, body: Uint8Array): Bytes => concat(u32(1 + body.length), new Uint8Array([type]), body);

/** WebSocket 上的外层帧。 */
class Wire {
  private buf: Bytes = new Uint8Array(0);
  private queue: [number, Bytes][] = [];
  private want?: () => void;
  error?: QError;
  private constructor(private ws: WebSocket) {
    ws.onmessage = (e) => { if (!this.error) this.feed(new Uint8Array(e.data as ArrayBuffer)); };
    ws.onclose = () => this.fail(new QError(0, 'connection closed'));
    ws.onerror = () => this.fail(new QError(0, 'connection failed'));
  }
  static dial(url: string): Promise<Wire> {
    return new Promise((ok, no) => {
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      const t = setTimeout(() => { no(new QError(0, 'connect timeout')); ws.close(); }, 12_000);
      ws.onopen = () => { clearTimeout(t); ok(new Wire(ws)); };
      ws.onerror = ws.onclose = () => { clearTimeout(t); no(new QError(0, 'cannot connect')); };
    });
  }
  private feed(d: Bytes): void {
    this.buf = this.buf.length ? concat(this.buf, d) : d;
    let p = 0;
    while (this.buf.length - p >= 5) {
      const n = new DataView(this.buf.buffer, this.buf.byteOffset).getUint32(p);
      if (n < 1 || n > MAX_OUTER) return this.fail(new QError(14, 'bad frame length'));
      if (this.buf.length - p < 4 + n) break;
      this.queue.push([this.buf[p + 4], this.buf.slice(p + 5, p + 4 + n)]);
      p += 4 + n;
    }
    this.buf = this.buf.subarray(p) as Bytes;
    this.wake();
  }
  private wake(): void { const w = this.want; this.want = undefined; w?.(); }
  fail(e: QError): void { if (this.error) return; this.error = e; this.ws.close(); this.wake(); }
  async next(): Promise<[number, Bytes]> {
    while (!this.queue.length) { if (this.error) throw this.error; await new Promise<void>((r) => { this.want = r; }); }
    return this.queue.shift()!;
  }
  send(b: Bytes): void { if (!this.error) this.ws.send(b); }
}

export class Stream {
  /** 收到的数据块；undefined = 结束。 */
  private q: Bytes[] = [];
  private wakeUp?: () => void;
  private window = WIN;
  private consumed = 0;
  recvLeft = WIN;
  sendLeft = WIN;
  opened = false;
  ended = false;
  error?: QError;
  constructor(private c: Conn, readonly id: number) {}

  push(b: Bytes): void { this.q.push(b); this.notify(); }
  notify(): void { const w = this.wakeUp; this.wakeUp = undefined; w?.(); }
  private wait(): Promise<void> { return new Promise((r) => { this.wakeUp = r; }); }
  async ready(): Promise<void> { while (!this.opened) { if (this.error) throw this.error; await this.wait(); } }

  async read(): Promise<Bytes | undefined> {
    while (!this.q.length) { if (this.error) throw this.error; if (this.ended) return undefined; await this.wait(); }
    const b = this.q.shift()!;
    this.consumed += b.length;
    if (this.consumed >= this.window / 4 && !this.ended) {
      let give = this.consumed;
      this.consumed = 0;
      if (!this.q.length && this.window < MAX_WIN) { give += this.window; this.window *= 2; }   // 瓶颈在线路：放大窗口
      this.recvLeft += give;
      this.c.send(WINDOW, this.id, u32(give));
    }
    return b;
  }
  async write(b: Uint8Array): Promise<void> {
    for (let off = 0; off < b.length;) {
      while (this.sendLeft <= 0) { if (this.error) throw this.error; await this.wait(); }
      if (this.error) throw this.error;
      const n = Math.min(16384, b.length - off, this.sendLeft);
      this.sendLeft -= n;
      this.c.send(DATA, this.id, b.slice(off, off + n));
      off += n;
    }
  }
  eof(): void { this.c.send(EOF, this.id, new Uint8Array(0)); }
  reset(): void { if (this.ended || this.error) return; this.error = new QError(19, 'cancelled'); this.c.streams.delete(this.id); this.c.send(RESET, this.id, json({ error: 19, message: 'cancelled' })); this.notify(); }
}

/** 一条已核对身份的加密连接（匿名访问公开网站）。 */
export class Conn {
  readonly streams = new Map<number, Stream>();
  private nextId = 1;
  private tail: Promise<void> = Promise.resolve();
  private beat: ReturnType<typeof setInterval>;
  private last = Date.now();
  why?: QError;
  private constructor(private w: Wire, private tx: Direction, private rx: Direction, readonly nodeId: string, readonly expiresAt: number) {
    this.beat = setInterval(() => {
      const idle = Date.now() - this.last;
      if (idle > 60_000) this.close(new QError(0, 'connection lost')); else if (idle > 20_000) this.send(PING, 0, new Uint8Array(8));
    }, 5_000);
    void this.loop();
  }

  /** nodeId = 期望的网关身份；对方不能证明自己持有它的私钥时抛错，不会发送任何请求。 */
  static async connect(host: string, port: number, nodeId: string): Promise<Conn> {
    const w = await Wire.dial(`ws://${host}:${port}/qssl`);
    const timer = setTimeout(() => w.fail(new QError(0, 'handshake timeout')), 30_000);
    try {
      const h = helloClient(nodeId);
      w.send(utf8.encode('QSSLS/1\n'));
      w.send(outer(CLIENT_HELLO, utf8.encode(h.hello)));
      const { sid, th, ss } = h.finish(parse(await expect(w, SERVER_HELLO))), prk = hmac(sha3_256, th, ss);
      ss.fill(0);
      const tx = new Direction(sid, 0, expand(prk, 'QSSL1 stream c2s', 32)), rx = new Direction(sid, 1, expand(prk, 'QSSL1 stream s2c', 32));
      w.send(await tx.seal(AUTH, 0, json({ anonymous: true }), finished(expand(prk, 'QSSL1 stream client finished', 32), th)));
      const a = await rx.open(await expect(w, RECORD), finished(expand(prk, 'QSSL1 stream server finished', 32), th)), m = parse(a.payload);
      prk.fill(0);
      if (a.type !== AUTH_OK) throw errorOf(m);
      return new Conn(w, tx, rx, nodeId, Number(m.expiresAt));
    } catch (e) { w.fail(e instanceof QError ? e : new QError(14, String(e))); throw e; } finally { clearTimeout(timer); }
  }

  get closed(): boolean { return !!this.why; }

  send(type: number, stream: number, p: Uint8Array): void {
    this.tail = this.tail.then(async () => {
      if (this.why) return;
      if (this.tx.needRekey) this.w.send(await this.tx.seal(REKEY, 0, new Uint8Array(0)));
      this.w.send(await this.tx.seal(type, stream, p));
    }).catch((e) => this.close(e instanceof QError ? e : new QError(14, String(e))));
  }

  async open(req: Record<string, unknown>): Promise<Stream> {
    if (this.why) throw this.why;
    const s = new Stream(this, this.nextId);
    this.nextId += 2;
    this.streams.set(s.id, s);
    this.send(OPEN, s.id, json(req));
    await s.ready();
    return s;
  }

  private async loop(): Promise<void> {
    try {
      while (!this.why) {
        const [t, b] = await this.w.next();
        if (t !== RECORD) throw new QError(14, 'unexpected frame');
        const f = await this.rx.open(b);
        this.last = Date.now();
        this.handle(f);
      }
    } catch (e) { this.close(e instanceof QError ? e : new QError(14, String(e))); }
  }

  private handle(f: Frame): void {
    if (f.type === PING) return this.send(PONG, 0, f.payload);
    if (f.type === PONG || f.type === REKEY) return;
    if (f.type === GOAWAY) throw errorOf(parse(f.payload));
    if (![OPENED, RESET, DATA, EOF, WINDOW, CTRL].includes(f.type)) throw new QError(14, 'unknown frame');
    const s = this.streams.get(f.stream);
    if (!s) { if (f.stream % 2 === 0 || f.stream >= this.nextId) throw new QError(14, 'unknown stream'); return; }
    if (f.type === OPENED) s.opened = true;
    else if (f.type === DATA) {
      if (s.ended || (s.recvLeft -= f.payload.length) < 0) throw new QError(14, 'window exceeded');
      if (f.payload.length) return s.push(f.payload);
    } else if (f.type === EOF) { s.ended = true; this.streams.delete(s.id); }
    else if (f.type === WINDOW) {
      if (f.payload.length !== 4) throw new QError(14, 'bad window');
      s.sendLeft += new DataView(f.payload.buffer, f.payload.byteOffset).getUint32(0);
      if (s.sendLeft > MAX_WIN) throw new QError(14, 'bad window');
    } else if (f.type === RESET) { s.error = errorOf(parse(f.payload)); this.streams.delete(s.id); }
    s.notify();
  }

  close(why = new QError(0, 'closed')): void {
    if (this.why) return;
    this.why = why;
    clearInterval(this.beat);
    this.w.fail(why);
    for (const s of this.streams.values()) { s.error ??= why; s.notify(); }
    this.streams.clear();
  }
}

async function expect(w: Wire, type: number): Promise<Bytes> {
  const [t, b] = await w.next();
  if (t === ERROR) throw errorOf(parse(b));
  if (t !== type) throw new QError(14, 'unexpected frame');
  return b;
}

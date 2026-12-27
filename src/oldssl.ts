// QCC-SSL v1.0.0（HTTP 绑定）：namespace 节点使用的格式。POST /v1/qssl/hello 握手，POST /v1/qssl/rec 发一条加密请求。
import { hmac } from './vendor/hashes/hmac.ts';
import { sha3_256 } from './vendor/hashes/sha3.ts';
import { concat, expand, helloClient, QError, sealRecord, openRecord } from './qssl.ts';

const ascii = new TextEncoder(), dec = new TextDecoder();

/** 向身份为 nodeId 的节点发一个 GET，返回 JSON。对方不能证明身份时抛错。 */
export async function getJson(base: string, nodeId: string, path: string, ms = 10_000): Promise<Record<string, any>> {
  const post = async (p: string, body: Uint8Array<ArrayBuffer> | string, type: string): Promise<Uint8Array<ArrayBuffer>> => {
    let r: Response;
    try { r = await fetch(base + p, { method: 'POST', body, headers: { 'Content-Type': type }, signal: AbortSignal.timeout(ms), credentials: 'omit', cache: 'no-store', redirect: 'error' }); }
    catch { throw new QError(0, 'cannot reach ' + base); }
    if (!r.ok) throw new QError(r.status === 429 ? 11 : 14, 'HTTP ' + r.status);
    return new Uint8Array(await r.arrayBuffer());
  };
  const h = helloClient(nodeId), { sid, th, ss } = h.finish(JSON.parse(dec.decode(await post('/v1/qssl/hello', h.hello, 'application/json'))));
  const prk = hmac(sha3_256, th, ss), k = (l: string, n: number): Uint8Array<ArrayBuffer> => expand(prk, l, n);
  ss.fill(0);
  const cf = hmac(sha3_256, k('QSSL1 finished', 32), concat(ascii.encode('QSSL1 client finished'), th));
  const wire = await sealRecord(k('QSSL1 c2s key', 32), k('QSSL1 c2s iv', 12), sid, 0, 0, ascii.encode(`GET ${path} HTTP/1.1\r\n\r\n`), cf);
  const plain = await openRecord(k('QSSL1 s2c key', 32), k('QSSL1 s2c iv', 12), sid, 1, 0, await post('/v1/qssl/rec', wire, 'application/octet-stream'));
  const t = dec.decode(plain), i = t.indexOf('\r\n\r\n');
  if (i < 0 || !/^HTTP\/1\.1 200/.test(t)) throw new QError(17, 'namespace node: ' + t.slice(0, 60));
  return JSON.parse(t.slice(i + 4));
}

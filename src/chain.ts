// 从 QCC 链解析网站：名字 → 谁有权发布 → 授权了哪些节点。每一步都能独立验证，没有证书机构，也不使用 DNS。
//
//   链节点（过半数一致）  tag qccio → 注册局 namespace.qccio（tag 持有人发布）→ namespace 节点名单
//   链节点（过半数一致）  safe.qccio → 应用声明（qcc-app 2）与节点名单（qcc-name-nodes）的各个发布者
//   namespace 节点（没有分歧时 ≥2 个一致，有分歧时过半数，用链上名单里的 nodeId 核对身份） safe.qccio 现在属于谁
//   → 只采用发布者 = 名字持有人的那一份；名单里 role=web 的节点就是可以连接的网关
import { getJson } from './oldssl.ts';
import { sha3_256 } from './vendor/hashes/sha3.ts';
import { QError } from './qssl.ts';
import { parseAddress, Site } from './site.ts';

export interface WebNode { nodeId: string; host: string; port: number; priority: number }
export interface Resolved { name: string; owner: string; tagOwner: string; appTx: string; nodesTx: string; title: string; domains: string[]; nodes: WebNode[]; chainVotes: string; nameVotes: string; until: number }

/** 链上查询的错误：kind 决定显示给用户的说明。 */
export class ChainError extends Error {
  constructor(readonly kind: 'setup' | 'offline' | 'disagree' | 'unknown' | 'unregistered' | 'owner' | 'nodes' | 'alias', message: string) { super(message); }
}

const dec = new TextDecoder(), HEX = /^[0-9a-f]{64}$/, ADDR = /^Q[1-9A-HJ-NP-Za-km-z]{33}$/, V4 = /^(\d{1,3}\.){3}\d{1,3}$/;
const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const cache = new Map<string, Resolved>(), entries = new Map<string, Site>();

/** 检查一行链节点，返回规范写法；格式不对返回 null。接受 http://主机:端口、主机:端口（默认 9080）、httpqs://nodeId@主机:端口/。 */
export function chainEntry(s: string): string | null {
  if (/^httpqs:/.test(s) || s.includes('@')) { const a = parseAddress(s); return a && !a.name && a.node ? `httpqs://${a.node}@${a.host}:${a.port}/` : null; }
  const m = /^(?:http:\/\/)?(\[[0-9a-fA-F:]+\]|[A-Za-z0-9.-]+)(?::(\d{1,5}))?\/?$/.exec(s), port = Number(m?.[2] ?? 9080);
  return m && port > 0 && port < 65536 ? `http://${m[1].toLowerCase()}:${port}` : null;
}

/** 收集回答：够数之后再等 grace 毫秒就返回，停机的节点不拖慢访问。 */
function gather<T>(jobs: Promise<T>[], enough: number, grace = 1000): Promise<T[]> {
  return new Promise((done) => {
    const got: T[] = [];
    let left = jobs.length, t: ReturnType<typeof setTimeout> | undefined;
    const end = (): void => { clearTimeout(t); done([...got]); }, step = (): void => { if (--left === 0) end(); else if (got.length >= enough && !t) t = setTimeout(end, grace); };
    if (!left) end();
    for (const j of jobs) j.then((v) => { got.push(v); step(); }, step);
  });
}

const within = <T>(p: Promise<T>, ms: number): Promise<T> => new Promise((ok, no) => { const t = setTimeout(() => no(new QError(0, 'timeout')), ms); p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }); });

async function fetchChain(u: string, path: string): Promise<any> {
  if (u.startsWith('http:')) {
    const r = await fetch(u + path, { signal: AbortSignal.timeout(8_000), credentials: 'omit', cache: 'no-store', redirect: 'error' });
    if (!r.ok) throw new QError(17, 'HTTP ' + r.status);
    return r.json();
  }
  let s = entries.get(u);
  if (!s) { const a = parseAddress(u)!; entries.set(u, s = new Site(a.host, a.port, a.node)); }
  const r = await within(s.request(path), 12_000);
  if (r.status !== 200) throw new QError(17, 'HTTP ' + r.status);
  return JSON.parse(dec.decode(r.body));
}

/** 问全部链节点。至少过半数要有回答。 */
async function ask(chain: string[], path: string): Promise<any[]> {
  const ok = await gather(chain.map((u) => fetchChain(u, path)), quorum(chain));
  if (ok.length < quorum(chain)) throw new ChainError('offline', `${ok.length}/${chain.length}`);
  return ok;
}
const quorum = (chain: string[]): number => Math.floor(chain.length / 2) + 1;

function count<T>(items: T[], key: (t: T) => string): Map<string, { n: number; v: T }> {
  const m = new Map<string, { n: number; v: T }>();
  for (const v of items) { const k = key(v), e = m.get(k); if (e) e.n++; else m.set(k, { n: 1, v }); }
  return m;
}

interface Tx { from: string; doc: Record<string, any> }
/** 按交易号取链上原文；过半数内容完全一致才采用。 */
async function tx(chain: string[], hash: string): Promise<Tx> {
  if (!HEX.test(hash)) throw new ChainError('disagree', 'bad tx hash');
  const open = (v: unknown): any => (typeof v === 'string' ? JSON.parse(v) : v), got: { from: string; text: string }[] = [];
  for (const r of await ask(chain, '/v1/hash/' + hash)) {
    if (r.ok !== true) continue;
    const t = open(open(r.data).tx);
    if (t.txHash !== hash || typeof t.from !== 'string' || !Array.isArray(t.payload)) continue;
    // 重新计算：内容 → 内容哈希 → 签名原文（payloadForHash）→ 交易哈希，任何一处被改都对不上
    const raw = Uint8Array.from(t.payload as number[], (b) => b & 255), p = String(t.payloadForHash).split('|');
    if (p.length !== 5 || p[0] !== 'QCCData' || p[1] !== t.from || p[3] !== hex(sha3_256(raw)) || hex(sha3_256(new TextEncoder().encode(t.payloadForHash))) !== hash) continue;
    got.push({ from: t.from, text: dec.decode(raw) });
  }
  const best = [...count(got, (g) => g.from + '\n' + g.text).values()].find((e) => e.n >= quorum(chain));
  if (!best) throw new ChainError('disagree', 'transaction ' + hash.slice(0, 8));
  return { from: best.v.from, doc: JSON.parse(best.v.text) };
}

interface Listed { nodeId: string; host: string; port: number; role: string; priority: number }
/** 节点名单原文 → 节点。publisher 必须等于名单的发布者。 */
async function nodeList(chain: string[], hash: string, appId: string, publisher: string): Promise<{ ttl: number; nodes: Listed[] }> {
  const t = await tx(chain, hash);
  if (t.from !== publisher || t.doc.protocol !== 'qcc-name-nodes' || t.doc.appId !== appId || !Array.isArray(t.doc.nodes)) throw new ChainError('nodes', appId);
  const nodes: Listed[] = [];
  for (const n of t.doc.nodes) {
    if (!ADDR.test(n?.nodeId) || typeof n.ip !== 'string' || !Number.isInteger(n.port) || n.port < 1 || n.port > 65535) continue;
    if (V4.test(n.ip)) nodes.push({ nodeId: n.nodeId, host: n.ip, port: n.port, role: String(n.role), priority: Number.isInteger(n.priority) ? n.priority : 100 });
    else if (/^[0-9a-fA-F:]+$/.test(n.ip)) nodes.push({ nodeId: n.nodeId, host: `[${n.ip}]`, port: n.port, role: String(n.role), priority: Number.isInteger(n.priority) ? n.priority : 100 });
  }
  return { ttl: Number.isInteger(t.doc.ttlSeconds) ? t.doc.ttlSeconds : 600, nodes };
}

export async function resolve(chain: string[], name: string, alias = '', fresh = false): Promise<Resolved> {
  if (!chain.length) throw new ChainError('setup', '');
  const old = cache.get(name);
  let r = !fresh && old && Date.now() < old.until ? old : await lookup(chain, name);
  // 用户输入的是互联网域名：发布者必须在声明里写明这个域名
  if (alias && !r.domains.includes(alias)) throw new ChainError('alias', alias);
  return r;
}

async function lookup(chain: string[], name: string): Promise<Resolved> {
  const tag = name.slice(name.indexOf('.') + 1), need = quorum(chain);
  const [apps, spaces] = await Promise.all([ask(chain, '/v1/dns/app/' + name), ask(chain, '/v1/dns/namespace/' + tag)]);

  // 1. 谁发布过 safe.qccio（任何人都能发布，所以这里只是候选）
  const cands = apps.flatMap((a) => (a.found === true && Array.isArray(a.data?.candidates) ? a.data.candidates : []));
  const agreed = [...count(cands, (c: any) => `${c.from}|${c.appTx}|${c.nodesTx}`).values()].filter((e) => e.n >= need);
  if (!agreed.length) {
    if (apps.filter((a) => a.ok === true && a.found === false).length >= need) throw new ChainError('unknown', name);
    throw new ChainError('disagree', name);
  }

  // 2. 注册局：由 tag 持有人发布
  const ns = [...count(spaces.filter((s) => s.found === true), (s: any) => `${s.data.tagOwner}|${s.data.namespace?.from}|${s.data.namespace?.nodesTx}`).values()].find((e) => e.n >= need);
  if (!ns || ns.v.data.namespace.from !== ns.v.data.tagOwner) throw new ChainError('disagree', 'namespace.' + tag);
  const tagOwner: string = ns.v.data.tagOwner;
  const registry = (await nodeList(chain, ns.v.data.namespace.nodesTx, 'namespace.' + tag, tagOwner)).nodes.filter((n) => n.role === 'name');

  // 3. 名字现在属于谁
  const verify = async (address: string): Promise<any[]> => (await gather(registry.map((n) => getJson(`http://${n.host}:${n.port}`, n.nodeId, `/v1/verify?name=${encodeURIComponent(name)}&address=${address}`)), Math.floor(registry.length / 2) + 1)).filter((a) => a.name === name);
  const answers = await verify(agreed[0].v.from);
  const holders = count(answers, (a) => (a.status === 'NOT_FOUND' ? '' : String(a.address))), min = Math.min(2, registry.length), top = [...holders.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  if (!top || top[1].n < min) throw new ChainError('offline', `namespace ${top?.[1].n ?? 0}/${registry.length}`);
  // 有分歧时必须过半数一致：个别节点出错或说谎不影响访问，也骗不了人
  if (holders.size > 1 && top[1].n < Math.floor(registry.length / 2) + 1) throw new ChainError('disagree', 'namespace.' + tag);
  if (!top[0]) throw new ChainError('unregistered', name);
  const mine = agreed.find((c) => c.v.from === top[0]);
  if (!mine) throw new ChainError('owner', top[0]);
  // 持有人不是第一个候选时，再确认一次授权仍然有效（质押没有撤销）
  const valid = mine === agreed[0] ? answers.filter((a) => a.match === true).length
    : (await verify(top[0])).filter((a) => a.match === true).length;
  if (valid < min) throw answers.some((a) => a.status === 'UNVERIFIED') ? new ChainError('offline', 'namespace') : new ChainError('unregistered', name);

  // 4. 回到链上原文，不只看索引结果
  const owner = top[0], c: any = mine.v;
  const app = await tx(chain, c.appTx);
  if (app.from !== owner || app.doc.protocol !== 'qcc-app' || app.doc.appId !== name || app.doc.tag !== tag) throw new ChainError('disagree', name);
  if (!c.nodesTx) throw new ChainError('nodes', name);
  const list = await nodeList(chain, c.nodesTx, name, owner), nodes = list.nodes.filter((n) => n.role === 'web');
  if (!nodes.length) throw new ChainError('nodes', name);
  const domains = Array.isArray(app.doc.app?.domains) ? app.doc.app.domains.filter((d: unknown) => typeof d === 'string' && /^[a-z0-9.-]{4,253}$/.test(d)) : [];
  const r: Resolved = { name, owner, tagOwner, appTx: c.appTx, nodesTx: c.nodesTx, title: String(app.doc.app?.name ?? ''), domains, nodes, chainVotes: `${mine.n}/${chain.length}`, nameVotes: `${valid}/${registry.length}`, until: Date.now() + Math.min(600, Math.max(30, list.ttl)) * 1000 };
  cache.set(name, r);
  return r;
}

/** 连接次序：priority 小的在前，相同的随机排列（分流）。 */
export function order(nodes: WebNode[]): WebNode[] {
  return nodes.map((n) => ({ n, r: Math.random() })).sort((a, b) => a.n.priority - b.n.priority || a.r - b.r).map((x) => x.n);
}

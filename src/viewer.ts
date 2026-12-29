import { QError } from './qssl.ts';
import { type Address, formatAddress, parseAddress, type Reply, Site } from './site.ts';
import { BASE, Loader, local } from './page.ts';
import { chainEntry, ChainError, order, resolve, type Resolved } from './chain.ts';
import { CHAIN, NETWORK } from './config.ts';
import shim from 'shim';

const zh = navigator.language.toLowerCase().startsWith('zh');
const t = (c: string, e: string): string => (zh ? c : e);
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const addr = $<HTMLInputElement>('addr'), chip = $('chip'), info = $('info'), panel = $('panel'), note = $('note'), bar = $('load');

interface Saved { title: string; node: string; at: number; owner?: string }
const sites = new Map<string, Site>(), stores = new Map<string, Record<string, Record<string, string>>>();
let page = $<HTMLIFrameElement>('page');
let turn = 0, cur: { site: Site; loader: Loader; a: Address; who?: Resolved } | undefined, html = '', hash = '', skip = false, setup = false;

const chainList = async (): Promise<string[]> => { const c = (await chrome.storage.local.get('chain')).chain; return Array.isArray(c) && c.length ? (c as string[]) : CHAIN; };
const saved = async (): Promise<Record<string, Saved>> => ((await chrome.storage.local.get('sites')).sites ?? {}) as Record<string, Saved>;
const el = (tag: string, props: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElement => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; };
const button = (label: string, f: () => void, cls = 'btn'): HTMLElement => { const b = el('button', { type: 'button', class: cls }, label); b.onclick = f; return b; };

function show(...kids: (Node | string)[]): HTMLElement { const d = el('div', {}, ...kids); panel.replaceChildren(d); panel.hidden = false; page.hidden = true; return d; }
function fail(title: string, ...rest: (Node | string)[]): void { bar.hidden = true; chip.hidden = true; show(el('h1', {}, title), ...rest).className = 'bad'; }
function ask(text: string, label?: string, f?: () => void): void {
  const [a, n] = note.querySelectorAll('button');
  note.querySelector('span')!.textContent = text;
  a.hidden = !label; a.textContent = label ?? ''; a.onclick = () => { note.hidden = true; f?.(); };
  n.textContent = t('关闭', 'Close'); n.onclick = () => { note.hidden = true; };
  note.hidden = false;
}

async function home(): Promise<void> {
  turn++; cur = undefined; addr.value = ''; chip.hidden = info.hidden = note.hidden = bar.hidden = true; document.title = 'QCC-SSL';
  const all = Object.entries(await saved()).sort((a, b) => b[1].at - a[1].at), ul = el('ul');
  for (const [k, s] of all) ul.append(el('li', {}, el('a', { href: '#httpqs://' + (s.node ? `${s.node}@${k}` : k) + '/' }, el('b', {}, s.title || k), el('small', {}, s.node ? `${k} · ${s.node}` : `${k} · ${t('链上名字', 'on-chain name')}`)),
    button(t('删除', 'Remove'), async () => { const m = await saved(); delete m[k]; await chrome.storage.local.set({ sites: m }); void home(); })));
  const chain = await chainList(), box = el('textarea', { rows: '4', spellcheck: 'false', 'aria-label': t('链节点', 'Chain nodes'), placeholder: 'http://203.0.113.10:9080' }) as HTMLTextAreaElement, msg = el('small', {});
  box.value = chain.join('\n');
  const settings = el('details', {}, el('summary', {}, t(`QCC 链节点（${chain.length} 个）`, `QCC chain nodes (${chain.length})`)),
    el('p', {}, t('插件通过这些链节点查询网站由谁发布、授权了哪些服务器。每行一个，至少 3 个，过半数回答一致才采用。', 'The extension asks these chain nodes who publishes a site and which servers are authorised. One per line, at least 3; a majority must agree.')), box,
    button(t('保存', 'Save'), async () => {
      const lines = box.value.split('\n').map((x) => x.trim()).filter(Boolean), ok = lines.map(chainEntry), bad = ok.findIndex((x) => !x);
      if (bad >= 0) { msg.textContent = t(`第 ${bad + 1} 行格式不对，应该是 http://主机:端口`, `Line ${bad + 1} is not valid; expected http://host:port`); return; }
      if (new Set(ok).size !== ok.length) { msg.textContent = t('节点不能重复', 'Nodes must be different'); return; }
      // 自己填的节点需要浏览器授权访问它的地址
      const origins = ok.filter((x) => x!.startsWith('http:')).map((x) => `http://${new URL(x!).hostname}/*`);
      if (origins.length && !(await chrome.permissions.request({ origins }))) { msg.textContent = t('没有保存：需要允许访问这些节点', 'Not saved: access to these nodes must be allowed'); return; }
      await chrome.storage.local.set({ chain: ok });
      msg.textContent = ok.length && ok.length < 3 ? t('已保存。少于 3 个时，一个节点出问题就无法判断真假', 'Saved. With fewer than 3 entries a single faulty node cannot be detected') : t('已保存', 'Saved');
    }), ' ', msg);
  show(el('h1', {}, t('用后量子加密打开网站', 'Open a website over post-quantum encryption')),
    el('p', {}, t('输入 QCC 链上的名字，例如 ', 'Enter a name from the QCC chain, for example '), el('code', {}, 'httpqs://safe.qccio'), t('。也可以粘贴带 nodeId 的链接。', '. A link with a nodeId works too.')),
    ...(chain === CHAIN ? [el('p', {}, el('small', {}, t(`测试版，当前查询 ${NETWORK[0]}。`, `Beta version, reading the ${NETWORK[1]}.`)))] : []), ...(all.length ? [ul] : []), settings);
  if (setup) { setup = false; settings.setAttribute('open', ''); box.focus(); } else addr.focus();
}

function errorText(e: unknown): [string, string] {
  if (e instanceof ChainError) switch (e.kind) {
    case 'setup': return [t('还没有设置 QCC 链节点', 'No QCC chain nodes yet'), t('按名字打开网站，需要先查询 QCC 链。', 'Opening a site by name needs the QCC chain.')];
    case 'offline': return [t('查不到链上信息', 'Cannot read the chain'), t(`回答的节点不够（${e.message}），无法确认这个网站的身份，所以没有连接。`, `Too few nodes answered (${e.message}), so the site cannot be confirmed and was not opened.`)];
    case 'disagree': return [t('节点的回答不一致，已停止', 'Nodes disagree. Stopped'), t(`不同节点对 ${e.message} 给出了不同的结果。可能是刚发布新版本、还没有同步，也可能有节点在说谎。请稍后再试。`, `Nodes gave different answers about ${e.message}. A new version may still be spreading, or a node may be lying. Try again later.`)];
    case 'unknown': return [t('链上没有这个网站', 'No such site on the chain'), t(`${e.message} 没有发布应用声明。`, `${e.message} has not published an application declaration.`)];
    case 'unregistered': return [t('这个名字没有有效的登记', 'This name is not validly registered'), t(`namespace 里没有 ${e.message}，或者它的质押已经撤销。`, `${e.message} is not in the namespace, or its pledge has been withdrawn.`)];
    case 'owner': return [t('发布者不是名字的持有人，已停止', 'The publisher does not own this name. Stopped'), t(`这个名字属于 ${e.message}，但持有人没有发布网站。链上的声明是别人发的，可能是冒充。`, `The name belongs to ${e.message}, who has not published a site. The declaration on the chain came from someone else and may be an impostor.`)];
    case 'nodes': return [t('这个网站还没有可用的服务器名单', 'This site has no usable server list'), e.message];
    case 'alias': return [t('链上没有授权这个域名', 'This domain is not authorised on the chain'), t(`网站的应用声明里没有写 ${e.message}。`, `The site’s declaration does not list ${e.message}.`)];
  }
  const code = e instanceof QError ? e.code : -1, m = e instanceof Error ? e.message : String(e);
  if (code === 3) return [t('身份不符，已停止连接', 'Identity mismatch. Connection stopped'), t('这台服务器不能证明自己是链接里写的网关。可能是地址写错、服务器更换了密钥，或者有人冒充。没有发送任何请求。', 'This server could not prove it is the gateway named in the link: wrong address, replaced keys, or an impostor. No request was sent.')];
  if (code === 0) return [t('连不上服务器', 'Cannot reach the server'), t('请检查地址和端口；网关需要 0.6.0 或更高版本，并在端口映射里单独开放这个端口。', 'Check the address and port. The gateway must be 0.6.0 or newer with this port opened in its port mapping.')];
  if (code === 4) return [t('没有权限', 'Not allowed'), t('这个网站只允许指定的证书访问，浏览器插件目前只能打开公开网站。', 'This site only accepts listed certificates. The extension can only open public sites for now.')];
  if (code === 11) return [t('服务器繁忙', 'Server is busy'), t('请稍后再试。', 'Try again later.')];
  if (code === 17) return [t('网站没有响应', 'The website did not answer'), t('网关已连接，但后面的网站程序没有运行或回答不完整。', 'The gateway is connected, but the website behind it is not running or sent an incomplete answer.')];
  return [t('打不开', 'Cannot open'), m];
}

async function go(text: string, trust = false, again = false): Promise<void> {
  const my = ++turn, i = text.indexOf('#'), a = parseAddress(i < 0 ? text : text.slice(0, i));
  hash = i < 0 ? '' : decodeURIComponent(text.slice(i + 1));
  note.hidden = info.hidden = true;
  addr.value = text;
  if (!a && /^(httpqs:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+){2,}(\/|$)/i.test(text) && !/^(httpqs:\/\/)?[\d.]+(\/|$)/.test(text)) return fail(t('不能确认这个域名对应哪个链上名字', 'This domain is not linked to an on-chain name'),
    el('p', {}, t('任何人都能在链上注册名字，所以只有核实过归属的互联网域名才能直接使用。请改用链上名字，例如 ', 'Anyone can register names on the chain, so only domains with verified ownership work directly. Use the on-chain name instead, for example '), el('code', {}, 'httpqs://safe.qccio')));
  if (!a) return fail(t('地址格式不对', 'Invalid address'), el('p', {}, t('应该是这样：', 'Expected: '), el('code', {}, 'httpqs://safe.qccio'), t(' 或 ', ' or '), el('code', {}, 'httpqs://Q…@203.0.113.10:8443/')));
  const key = a.name || `${a.host}:${a.port}`, known = (await saved())[key];
  if (a.name) { /* 身份由链上决定 */ } else if (!a.node) {
    if (!known) return fail(t('缺少网关身份', 'Gateway identity is missing'), el('p', {}, t('第一次打开时，需要包含 nodeId 的完整链接，否则无法判断对方是不是真的。', 'The first visit needs the full link including the nodeId; without it nobody can tell whether the server is genuine.')));
    a.node = known.node;
  } else if (known && known.node !== a.node && !trust) return fail(t('这个链接里的身份和上次不同', 'This link names a different identity than last time'), el('p', {}, t('如果不是网站方通知过更换密钥，请不要继续。', 'Do not continue unless the site announced a key change.')),
    el('p', {}, t('上次：', 'Before: '), el('code', {}, known.node)), el('p', {}, t('这次：', 'Now: '), el('code', {}, a.node)), button(t('返回', 'Go back'), () => { location.hash = ''; }, 'btn pri'), ' ', button(t('我已核实，继续', 'I have verified it, continue'), () => void go(text, true)));
  addr.value = formatAddress(a) + (hash ? '#' + hash : '');
  bar.hidden = false; bar.style.width = '15%';
  try {
    const { site, who } = await reach(a);
    if (my !== turn) return;
    // 记住每个名字的持有人：变了就先提醒（可能是正常转让，也可能是网络里有人伪造了链节点的回答）
    if (who && known?.owner && known.owner !== who.owner && !trust) {
      site.close();
      return fail(t('这个名字的持有人和上次不同', 'This name has a different owner than last time'), el('p', {}, t('可能是名字已经转让，也可能是你所在的网络有人伪造链上信息。请换一个网络再查一次，或向网站方核实。', 'The name may have been transferred, or someone on your network may be forging chain data. Check again from another network, or ask the site.')),
        el('p', {}, t('上次：', 'Before: '), el('code', {}, known.owner)), el('p', {}, t('这次：', 'Now: '), el('code', {}, who.owner)), button(t('返回', 'Go back'), () => { location.hash = ''; }, 'btn pri'), ' ', button(t('我已核实，继续', 'I have verified it, continue'), () => void go(text, true)));
    }
    bar.style.width = '40%';
    const loader = new Loader(site), id = siteId(a);
    let r!: Reply;
    for (let n = 0; ; n++) {
      r = await site.request(a.path, {}, (got, total) => { if (my === turn && total > 0) bar.style.width = `${40 + Math.min(1, got / total) * 40}%`; });
      const to = r.headers.get('location');
      if (r.status < 300 || r.status > 399 || !to) break;
      if (n >= 5) throw new QError(17, 'too many redirects');
      const next = inside(new URL(to, BASE + a.path).href, a, who);
      if (!next) { bar.hidden = true; if (my === turn) external(new URL(to, BASE + a.path).href); return; }
      a.path = next;
    }
    if (my !== turn) return;
    if (r.status === 503 && who && !again) { site.close(); sites.delete(siteId(a)); return go(text, trust, true); }      // 这台繁忙：忘掉它，重新逐台检查
    const file = !/^text\/|^application\/(json|xhtml\+xml)$/.test(r.type);
    if (file && cur && !page.hidden) {          // 从网页里点了下载：网页留在原处，地址和后退记录也不变
      save(r, a.path);
      bar.hidden = true; skip = true; addr.value = formatAddress(cur.a);
      return history.back();
    }
    cur = { site, loader, a, who };
    addr.value = formatAddress(a) + (hash ? '#' + hash : '');
    chip.textContent = who ? '✓ ' + who.name : t('✓ 后量子加密', '✓ Post-quantum');
    chip.hidden = false;
    let title = '';
    if (r.type === 'text/html' || r.type === 'application/xhtml+xml') {
      html = await loader.html(new TextDecoder(/charset=([\w-]+)/i.exec(r.headers.get('content-type') ?? '')?.[1] ?? 'utf-8').decode(r.body), a.path, shim);
      if (my !== turn) return;
      const s = JSON.stringify(stores.get(id) ?? {}).replace(/</g, '\\u003c');
      html = html.replace('<script>', () => `<script>__QCC_PATH__=${JSON.stringify(a.path).replace(/</g, '\\u003c')};__QCC_HASH__=${JSON.stringify(hash).replace(/</g, '\\u003c')};__QCC_STORE__=${s};</script><script>`);
      title = new DOMParser().parseFromString(html, 'text/html').title;
      const q = a.path.indexOf('?');
      // 每页一个新的隔离框架（改 src 会混进后退记录）；带上查询参数，网页脚本能读到 location.search
      const f = el('iframe', { id: 'page', src: 'frame.html' + (q < 0 ? '' : a.path.slice(q)) }) as HTMLIFrameElement;
      page.replaceWith(f);
      page = f; panel.hidden = true;
      document.title = title || key;
    } else if (r.type.startsWith('text/') || r.type === 'application/json') show(el('pre', {}, new TextDecoder().decode(r.body)));
    else save(r, a.path);
    bar.style.width = '100%';
    setTimeout(() => { if (my === turn) bar.hidden = true; }, 250);
    if (loader.problems.length) console.warn('blocked or missing:', loader.problems);
    const m = await saved();
    m[key] = { title: title || m[key]?.title || key, node: a.name ? '' : a.node, at: Date.now(), ...(who ? { owner: who.owner } : {}) };
    await chrome.storage.local.set({ sites: m });
  } catch (e) {
    if (my !== turn) return;
    const [h, p] = errorText(e);
    fail(h, el('p', {}, p), e instanceof ChainError && e.kind === 'setup' ? button(t('填写链节点', 'Enter chain nodes'), () => { setup = true; location.hash = ''; }, 'btn pri') : button(t('重试', 'Retry'), () => void go(text, trust), 'btn pri'));
  }
}

const siteId = (a: Address): string => a.name || `${a.node}@${a.host}:${a.port}`;

/** 连接网站。链上名字：依次尝试名单里的节点，连不上或繁忙（503）就换下一个。 */
async function reach(a: Address): Promise<{ site: Site; who?: Resolved }> {
  const id = siteId(a), old = sites.get(id);
  if (!a.name) {
    const s = old ?? new Site(a.host, a.port, a.node);
    sites.set(id, s);
    await s.connect();
    return { site: s };
  }
  let last: unknown;
  for (const fresh of [false, true]) {                        // 全部失败时重新查一次链：名单可能刚更新
    const who = await resolve(await chainList(), a.name, a.alias, fresh);
    const nodes = order(who.nodes), i = old ? nodes.findIndex((n) => n.nodeId === old.node && n.host === old.host && n.port === old.port) : -1;
    if (i > 0) nodes.unshift(...nodes.splice(i, 1));          // 优先沿用已连接的节点；已不在名单里的不再使用
    for (const n of nodes) {
      const s = old && i >= 0 && n.nodeId === old.node && n.host === old.host ? old : new Site(n.host, n.port, n.nodeId, a.alias || who.domains[0] || a.name);
      try {
        await s.connect();
        if (s !== old && (await s.request(a.path.split('?')[0], { method: 'HEAD' })).status === 503) throw new QError(11, 'busy');
        if (old && old !== s) old.close();
        sites.set(id, s);
        return { site: s, who };
      } catch (e) { last = e; s.close(); if (sites.get(id) === s) sites.delete(id); }
    }
  }
  throw last;
}

/** 同一网站内的路径；网站外返回 null。 */
function inside(u: string, a: Address, who?: Resolved): string | null {
  const p = local(u, BASE + a.path);
  if (p) return p;
  try { const x = new URL(u); return (who ? x.host === who.name || who.domains.includes(x.host) : x.host === `${a.host}:${a.port}`) ? x.pathname + x.search : null; } catch { return null; }
}
/** 只下载，绝不在插件自己的页面里打开：内容来自网站，不可信。 */
function save(r: Reply, path: string): void {
  const u = URL.createObjectURL(new Blob([r.body], { type: 'application/octet-stream' })), name = decodeURIComponent(path.split('?')[0].split('/').pop() || 'download');
  const a = el('a', { href: u, download: name }) as HTMLAnchorElement;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 60_000);
  if (page.hidden) show(el('h1', {}, t('已下载 ', 'Downloaded ') + name), el('p', {}, `${(r.body.length / 1048576).toFixed(1)} MB · QCC-SSL`));
}
function external(u: string): void {
  let x: URL;
  try { x = new URL(u); } catch { return; }
  if (!['http:', 'https:', 'mailto:', 'tel:'].includes(x.protocol)) return;
  ask(t(`这个链接离开了 QCC-SSL：${x.href.slice(0, 200)}`, `This link leaves QCC-SSL: ${x.href.slice(0, 200)}`), t('用普通方式打开', 'Open normally'), () => window.open(x.href, '_blank', 'noopener,noreferrer'));
}

addEventListener('message', async (e) => {
  const c = cur, m = e.data, w = page.contentWindow;
  if (e.source !== w || !c || !m) return;
  const at = BASE + c.a.path, back = (x: object): void => w!.postMessage({ id: m.id, ...x }, '*');
  try {
    if (m.type === 'ready') { if (html) w!.postMessage({ html }, '*'); html = ''; }
    else if (m.type === 'title') document.title = String(m.text).slice(0, 200) || document.title;
    else if (m.type === 'store') {
      const id = siteId(c.a), s = stores.get(id) ?? {};
      if (String(m.key).length + String(m.value).length < 65536) (s[m.area === 'sessionStorage' ? 'sessionStorage' : 'localStorage'] ??= {})[String(m.key)] = String(m.value);
      stores.set(id, s);
    } else if (m.type === 'note') ask(t('插件目前不支持提交这种表单', 'This kind of form is not supported yet'));
    else if (m.type === 'image') { const d = await c.loader.image(String(m.url), at); back(d ? { data: d } : { error: 'not found' }); }
    else if (m.type === 'fetch') {
      const p = inside(String(m.url), c.a, c.who);
      if (!p) return back({ error: 'blocked: outside this QCC-SSL site' });
      const r = await c.site.request(p, { method: String(m.method).toUpperCase(), headers: m.headers, body: m.body instanceof Uint8Array ? m.body : undefined });
      back({ status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? '' }, body: r.body });
    } else if (m.type === 'go') {
      const u = String(m.url), h = u.indexOf('#'), p = inside(u, c.a, c.who);
      if (!p) return external(u);
      if (m.download) { const r = await c.site.request(p); if (r.status === 200) save(r, p); return; }
      const to = formatAddress({ ...c.a, path: p }) + (h < 0 ? '' : u.slice(h));
      if (m.tab) window.open('viewer.html#' + to); else location.hash = to;
    }
  } catch (x) { if (m.id) back({ error: x instanceof Error ? x.message : String(x) }); }
});

$('bar').addEventListener('submit', (e) => { e.preventDefault(); const v = addr.value.trim(); if (!v) return void home(); if (location.hash.slice(1) === v) void go(v); else location.hash = v; });
chip.onclick = () => {
  if (!cur) return;
  const { site, loader, who } = cur, rows: [string, string][] = who ? [
    [t('名字', 'Name'), who.name], [t('持有人', 'Owner'), who.owner], [t('链节点一致', 'Chain nodes agree'), who.chainVotes], [t('namespace 节点一致', 'Namespace nodes agree'), who.nameVotes],
    [t('应用声明', 'Declaration'), who.appTx], [t('服务器名单', 'Server list'), t(`${who.nodesTx}（${who.nodes.length} 台）`, `${who.nodesTx} (${who.nodes.length})`)], [t('当前服务器', 'Current server'), `${site.host}:${site.port}`]] : [];
  rows.push([t('网关身份', 'Gateway identity'), site.node], [t('签名核对', 'Signature'), 'ML-DSA-87 ✓'], [t('密钥交换', 'Key exchange'), 'ML-KEM-1024'], [t('内容加密', 'Encryption'), 'AES-256-GCM'],
    [t('证书机构', 'Certificate authority'), t('没有使用', 'none')], [t('连接耗时', 'Connected in'), `${site.connectMs} ms`], [t('已接收', 'Received'), `${(site.bytes / 1024).toFixed(0)} KB`]);
  if (loader.problems.length) rows.push([t('未载入', 'Not loaded'), loader.problems.slice(0, 5).join('\n')]);
  info.replaceChildren(el('h2', {}, who ? t('QCC 链已确认：名字持有人授权了这台服务器', 'Confirmed on the QCC chain: the name owner authorised this server') : t('对方已证明自己是这个网关', 'The server proved it is this gateway')), el('dl', {}, ...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])));
  info.hidden = !info.hidden;
};
$('back').onclick = () => history.back();
$('fwd').onclick = () => history.forward();
$('reload').onclick = () => { if (location.hash.length > 1) void go(location.hash.slice(1)); };
$('home').onclick = () => { location.hash = ''; };
for (const [id, l] of [['back', t('后退', 'Back')], ['fwd', t('前进', 'Forward')], ['reload', t('刷新', 'Reload')], ['home', t('网站列表', 'Sites')]]) { $(id).title = l; $(id).setAttribute('aria-label', l); }
addr.placeholder = 'httpqs://safe.qccio';
addr.setAttribute('aria-label', t('地址', 'Address'));
document.documentElement.lang = zh ? 'zh-CN' : 'en';
const route = (): void => { if (skip) { skip = false; return; } if (location.hash.length > 1) void go(location.hash.slice(1)); else void home(); };
addEventListener('hashchange', route);
route();

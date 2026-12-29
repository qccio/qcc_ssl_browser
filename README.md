# QCC-SSL Browser

Browser extension (Chrome / Edge) that opens websites over QCC-SSL through [Qcc_Gateway](https://github.com/qccio/qcc_gateway): ML-KEM-1024 key exchange, ML-DSA-87 server identity, AES-256-GCM. No certificate authority.

用 QCC-SSL 打开网站的浏览器插件（Chrome / Edge，TypeScript）。

## 安装（测试版）
1. 浏览器打开 `chrome://extensions`（Edge 是 `edge://extensions`），打开“开发者模式”。
2. 从 [Releases](https://github.com/qccio/qcc_ssl_browser/releases) 下载 zip 并解压，“加载已解压的扩展程序” → 选择解压出的目录（自己编译的选 `dist`）。
3. 点插件图标，在插件页面的地址栏输入地址。也可以在浏览器地址栏输入 `qcc` 空格再输入。

两种地址：
- `httpqs://safe.qccio`：QCC 链上的名字，身份由链确认，装好就能用。
- `httpqs://<nodeId>@<主机>:8443/`：直接指定网关，身份由你拿到的链接决定。

## 链上确认
1. 向各个 QCC 链节点查询 `safe.qccio` 的应用声明（`qcc-app` 2）和服务器名单（`qcc-name-nodes`），过半数一致才采用。
2. 查询 tag `qccio` 的注册局 `namespace.qccio`，取得 namespace 节点和它们的 nodeId。
3. 经 QCC-SSL 向 namespace 节点查询名字现在属于谁、质押是否有效。
4. 只采用**名字持有人**发布的那一份。任何人都能在链上发布同名声明，但不会被采用。
5. 连接名单里 `role=web` 的节点并核对 nodeId；连不上或繁忙（503）就换下一台。`priority` 小的优先，相同的随机分流。

链上数据是公开的，插件直接用明文 HTTP 查询内置的链节点（`src/config.ts`），并重新计算交易哈希。首页可以换成自己的节点。

**明文查询的限制**：能同时改写你与所有链节点通信的人（例如你所在的 Wi-Fi 或运营商）可以伪造全部回答，过半数一致也发现不了。插件会记住每个名字的持有人，变化时先提醒，但第一次访问没有参照。等链节点的 `/v1/hash` 返回交易签名后，插件就能自行验签。需要更高安全时，可以把节点写成 `httpqs://<nodeId>@<主机>:<端口>/`，经链节点上的 Qcc_Gateway 查询。

互联网域名（`safe.qccio.com`）只有在 `src/config.ts` 里核实过归属、并且应用声明里写明了，才能使用。

## 工作方式
浏览器不允许插件直接使用 TCP，所以用 WebSocket 搬运字节，路径 `/qssl`。WebSocket 本身不加密，安全性全部来自里面的 QCC-SSL：先用 ML-DSA-87 核对 nodeId，通过后才发送请求。

网页在隔离框架里显示，没有网络权限，也不能访问插件和其他网站的数据；图片、样式、脚本、`fetch` 都由外层经 QCC-SSL 取回。

## 目前的限制
- 只能打开公开网站；不支持 Cookie 登录、POST 表单、网页里的 iframe、WebSocket、JS 模块（`import`）
- 旁观者仍能看到服务器 IP、端口和流量大小，也能看到 nodeId（握手的第一条消息是明文）
- 只用 nodeId 链接打开时，身份取决于链接本身，请从可信的地方取得

网关需要 0.6.0 或更高版本。

## 编译
```bash
npm install
npm run build
```
调试：`npm run dev`，修改后自动编译；在 `chrome://extensions` 点插件的刷新按钮，再在插件页面按 F12 → Sources，直接在 `.ts` 上下断点。
密码学源代码直接放在 `src/vendor`（noble，MIT），不通过 npm 引入；npm 只用于编译工具。

## License
Apache-2.0；`src/vendor`：MIT

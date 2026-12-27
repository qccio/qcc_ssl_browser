# 商店提交材料（Chrome Web Store / Microsoft Edge Add-ons）

上传的包：Releases 里的 `qcc-ssl-browser-x.y.z.zip`（两个商店用同一个）。
名称与简短描述由 `_locales` 自动填入。类别：Tools / Productivity。
隐私政策网址：仓库里 PRIVACY.md 的网页地址。支持邮箱：support@qccio.com
图标：`static/icon128.png`。截图：本目录 6 张（1280×800）。小宣传图：`promo-440x280.png`。
可见性：第一次选 Private（只有登记的测试账号能安装）。

## Description (English)
THIS EXTENSION IS FOR BETA TESTING. It reads the QCC testnet; names and records may be reset before the main network starts.

QCC-SSL Browser opens websites over QCC-SSL, a post-quantum channel that does not depend on certificate authorities or DNS.

Enter a name such as httpqs://safe.qccio. The extension:
• asks several QCC public chain nodes who published the site and which servers are authorised, and accepts only a majority answer
• checks with the namespace nodes who owns the name right now
• connects only to an authorised server that proves its identity with an ML-DSA-87 signature
• encrypts everything with keys agreed through ML-KEM-1024 and AES-256-GCM

If the publisher does not own the name, or the server cannot prove its identity, nothing is sent and the page is not opened.

Pages are shown in an isolated frame with no network access of its own and no access to your other tabs.

Current limits: public sites only. Login cookies, form posts and embedded frames are not supported yet. This is an early version and has not had a third-party security audit.

Open source under Apache-2.0.

## 描述（简体中文）
测试版（THIS EXTENSION IS FOR BETA TESTING）。目前查询的是 QCC 测试网，正式网启动前，名字和记录可能会重置。

QCC-SSL Browser 用 QCC-SSL 打开网站。这是一条抗量子加密通道，不依赖证书机构，也不依赖 DNS。

输入名字，例如 httpqs://safe.qccio，插件会：
• 向多个 QCC 公链节点查询网站由谁发布、授权了哪些服务器，过半数一致才采用
• 向 namespace 节点核对这个名字现在属于谁
• 只连接已授权、并且能用 ML-DSA-87 签名证明身份的服务器
• 用 ML-KEM-1024 协商密钥，用 AES-256-GCM 加密全部内容

发布者不是名字的持有人，或者服务器证明不了身份时，插件不发送请求，也不打开网页。

网页显示在隔离的框架里，框架自己没有网络权限，也接触不到你的其他标签页。

目前的限制：只能打开公开网站，暂不支持登录 Cookie、提交表单和内嵌框架。这是早期版本，还没有经过第三方安全审计。

以 Apache-2.0 开源。

## Single purpose（Chrome 必填）
Open websites that are served over the QCC-SSL post-quantum protocol and verify their identity on the QCC public chain.

## Permission justification（Chrome 必填）
- **storage** — Keeps the list of opened sites with their owner addresses (to warn when an owner changes) and the user's chain node list. Local only.
- **Host permissions (five http:// addresses)** — The default QCC public chain nodes. The extension reads public chain records from them to find out who published a site and which servers are authorised.
- **Optional host permission http://*/*** — Requested only when the user enters their own chain node, and only for that node's address.

## Remote code（Chrome 必填）
选择 **Yes**，说明填写：
> The extension's own logic is fully contained in the package. Because its purpose is to display websites, HTML and scripts belonging to the website the user opens are fetched over QCC-SSL and run only inside a manifest-declared sandboxed page (frame.html). That page has an opaque origin, no access to extension APIs, and a content security policy that blocks all network access. No remote code runs in extension pages or the service worker.

## Data usage（Chrome 必填）
勾选 **Web history**（要打开的名字会发给链节点，访问列表保存在本机），其他不勾选。三项承诺（不出售、不用于无关用途、不用于信用评估）全部勾选。

## Notes for reviewers / 给审核人员
> 1. Click the toolbar icon. 2. Enter httpqs://safe.qccio and press Enter. 3. The site opens and "✓ safe.qccio" appears on the left of the address bar; click it to see the verification details. 4. Enter httpqs://nothere.qccio to see a refusal. No account is needed.
> Source code and build steps: see the GitHub repository. dist/ is produced by "npm ci && npm run build" and is not minified, except for one small inlined script (src/shim.ts).

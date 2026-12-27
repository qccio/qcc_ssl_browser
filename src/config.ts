// 插件的默认设置。

/**
 * 默认的 QCC 链节点。链上数据是公开的，直接用明文 HTTP 查询，过半数一致才采用。
 * 用户可以在插件里换成自己的节点；也可以写成 httpqs://<nodeId>@<主机>:<端口>/，经网关加密查询。
 * 增加节点时，static/manifest.json 的 host_permissions 要同时加上它的地址。
 */
export const CHAIN: string[] = ['http://45.92.158.123:9080', 'http://192.131.142.226:9080', 'http://23.238.114.155:9080', 'http://104.128.190.31:9080', 'http://104.223.85.211:9080'];

/**
 * 互联网域名 → QCC tag。只收录已人工核实归属的域名：
 * 任何人都能在链上注册 tag，所以不能把 xxx.yyy.com 自动当成 xxx.yyy，否则抢注 tag 的人就能冒充别人的域名。
 */
export const DOMAINS: Record<string, string> = { 'qccio.com': 'qccio', 'osnsg.com': 'osnsg' };

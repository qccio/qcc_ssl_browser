#!/bin/bash
# 一条命令发布插件：提交代码 → 推送 → 打标签 → GitHub 自动编译出 zip（上传 Chrome / Edge 商店用）。
#   bash release.sh
set -euo pipefail
cd "$(dirname "$0")"
die() { echo "错误：$*" >&2; exit 1; }
WEB=https://github.com/qccio/qcc_ssl_browser
V=$(sed -n 's/.*"version": "\([0-9.]*\)".*/\1/p' static/manifest.json | head -1); TAG=v$V
[ -n "$V" ] || die "读不到 static/manifest.json 里的版本号"
grep -q "\"version\": \"$V\"" package.json || die "package.json 与 manifest.json 的版本号不一致"
case "$(curl -s -o /dev/null -w '%{http_code}' "$WEB/releases/download/$TAG/qcc-ssl-browser-$V.zip" || true)" in 2*|3*) die "${TAG} 已经发布过。要发布新版本，先修改 manifest.json 和 package.json 的版本号" ;; esac
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] || die "当前不在 main 分支"
git fetch -q origin main
git merge-base --is-ancestor origin/main HEAD || die "GitHub 上有本机没有的提交，请先在 IDE 里 Pull"
[ -f .github/workflows/release.yml ] || die "缺少 .github/workflows/release.yml（隐藏目录），请重新解压更新包"
grep -qs '^node_modules' .gitignore || printf 'node_modules/\ndist/\n' >> .gitignore
git add -A
if ! git diff --cached --quiet; then
  if git diff --cached --name-only --diff-filter=d | grep -iE '\.(key|pem|p12|crx)$'; then git reset -q; die "上面的文件可能含有密钥，不能上传"; fi
  echo "== 要提交的改动"; git diff --cached --stat | tail -30
  printf '提交说明（直接回车 = QCC-SSL Browser %s；Ctrl+C 取消）: ' "$V"; read -r MSG
  git commit -q -m "${MSG:-QCC-SSL Browser $V}"
fi
echo "== 推送"
git push -q origin main
git tag -f "$TAG" HEAD >/dev/null
git push -q --force origin "refs/tags/$TAG"
echo "GitHub 正在编译，大约 1 分钟：$WEB/actions"
echo "完成后下载 zip：$WEB/releases/tag/$TAG"
if [ "$(curl -s -o /dev/null -w '%{http_code}' "$WEB/blob/main/PRIVACY.md" || true)" != 200 ]; then echo "注意：仓库还不是公开的。商店要求隐私政策网址能公开访问，请到 Settings → Change visibility 改为 Public"; fi

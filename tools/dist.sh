#!/bin/sh
# Cloudflare Pages のビルドコマンド：公開するファイルだけを dist/ にまとめる
set -e
rm -rf dist
mkdir -p dist/data
cp -r index.html css js img about privacy robots.txt sitemap.xml dist/
cp -r data/config.js data/live-adapter.js data/overseas.js data/generated dist/data/
# 新しく公開するファイル・フォルダを足したときは、上の cp に足すこと
echo "dist ready"

#!/bin/sh
# Cloudflare Pages のビルドコマンド：公開するファイルだけを dist/ にまとめる
set -e
rm -rf dist
mkdir -p dist/data
cp -r index.html css js dist/
cp -r data/config.js data/live-adapter.js data/overseas.js data/generated dist/data/
echo "dist ready"

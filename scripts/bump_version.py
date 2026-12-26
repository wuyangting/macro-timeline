#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
缓存版本参数统一升级（跨平台）
背景：index.html 的资源引用与所有 import 都带 ?v=版本号（docs-v2/02-ARCHITECTURE.md「版本参数纪律」）。
      浏览器按完整 URL 缓存模块——改了 js/css/数据文件却不升版本号，别人（或你 git pull 之后）
      看到的仍是旧缓存，甚至新旧模块混载导致整页空白。
用法：
  python3 scripts/bump_version.py            # 自动生成新版本号（8 位日期 + 字母，同日自动递增）
  python3 scripts/bump_version.py 20270101a  # 指定版本号
规则：版本号 = 8 位日期 + 1 个小写字母；index.html 与 js/**/*.js 里的全部 ?v= 一次性统一替换。
      检测到多处版本号不一致（危险状态）时同样全部统一，并给出提示。
何时跑：任何会被浏览器加载的文件（index.html、css/、js/）有改动，提交前跑一次。
"""
import glob
import os
import re
import sys
import time
from collections import Counter

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAG = re.compile(r'\?v=([0-9A-Za-z]+)')


def next_tag(current):
    today = time.strftime('%Y%m%d')
    if len(current) == 1 and re.fullmatch(r'\d{8}[a-z]', current[0]) and current[0][:8] == today:
        if current[0][8] == 'z':
            raise SystemExit('今天的字母序号已用到 z，请显式指定新版本号')
        return today + chr(ord(current[0][8]) + 1)
    return today + 'a'


def main():
    files = [os.path.join(BASE, 'index.html')] + sorted(glob.glob(os.path.join(BASE, 'js', '**', '*.js'), recursive=True))
    sources, found = {}, Counter()
    for p in files:
        src = open(p, encoding='utf-8').read()
        tags = TAG.findall(src)
        if tags:
            sources[p] = (src, len(tags))
            found.update(tags)
    if not found:
        raise SystemExit('没有找到任何 ?v= 引用')
    current = sorted(found)
    new = sys.argv[1] if len(sys.argv) > 1 else next_tag(current)
    if not re.fullmatch(r'\d{8}[a-z]', new):
        raise SystemExit(f'版本号格式应为 8 位日期 + 1 个小写字母（如 20270101a），收到：{new}')
    if len(current) > 1:
        print(f'⚠ 检测到版本号混用 {dict(found)}（会让页面新旧模块混载），本次全部统一')
    total = 0
    for p, (src, n) in sources.items():
        out = TAG.sub(lambda m: f'?v={new}', src)
        if out != src:
            open(p, 'w', encoding='utf-8').write(out)
            print(f'  {os.path.relpath(p, BASE)}：{n} 处')
            total += n
    print(f'版本号 {" / ".join(current)} → {new}：共替换 {total} 处（{len(sources)} 个文件）')


if __name__ == '__main__':
    main()

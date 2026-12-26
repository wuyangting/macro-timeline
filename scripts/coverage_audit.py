#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
特殊事件覆盖审计（docs-v2/04-DATA-UPDATE.md §3.1 硬规则的可执行实现）
用途：找出 |当日涨跌| ≥ 2.5% 却没有任何事件解释的交易日（"缺口日"）
用法：python3 scripts/coverage_audit.py      （默认时代 + era-2020 都查；任一时代有缺口即退出码 1）
覆盖判定（与 SOP 一致）：
- 该日的 ±1 个交易日内存在任意精确日期事件 → 已覆盖
- 或该日恰为某事件"后N天"涨跌标签指向的交易日 → 已覆盖
- 月份级条目（"2026-08中旬""2025-10"等）不参与精确匹配
有缺口时：按 SOP §3 联网调研该日成因，录入事件后重跑本脚本，直到零缺口。
注意：事件日期落在休市日属合法特例（如耶稣受难日发布非农），只提示不算错。
"""
import os
import sys

from _dataio import DATA, ERAS, PRECISE, TAG, JsArray, parse_quotes, split_spans, tag_target, unquote

THRESHOLD = 0.025  # QQQ 阈值 2.5%（姊妹项目 spy-micro-timeline 为 1.5%）


def load_events(path, varname):
    """→ [(日期, [涨跌标签文本…])]"""
    ev = JsArray(path, varname)
    out = []
    for s, e in ev.spans():
        f = ev.fields(s, e)
        if len(f) < 7:
            continue
        ms, me = f[6]
        tags = []
        for a, b in split_spans(ev.src[ms + 1:me - 1]):
            m = TAG.match(ev.src[ms + 1 + a:ms + 1 + b])
            if m:
                tags.append(m.group(2))
        out.append((unquote(ev.text(f[1])), tags))
    return out


def audit(label, quotes, events):
    dates = [r[0] for r in quotes]
    closes = [float(r[4]) for r in quotes]
    idx = {d: i for i, d in enumerate(dates)}
    covered, offmarket = set(), []
    n_month = 0
    for date, tags in events:
        if not PRECISE.match(date):
            n_month += 1
            continue
        i = idx.get(date)
        if i is None:
            offmarket.append(date)
            continue
        covered.update(j for j in (i - 1, i, i + 1) if 0 <= j < len(dates))
        for text in tags:
            tgt = tag_target(text, i)
            if tgt and 0 <= tgt[1] < len(dates):
                covered.add(tgt[1])
    gaps = []
    for i in range(1, len(dates)):
        mv = closes[i] / closes[i - 1] - 1
        if abs(mv) >= THRESHOLD - 1e-9 and i not in covered:
            gaps.append((dates[i], mv * 100))
    print(f'[{label}] 交易日 {len(dates)}（{dates[0]} ~ {dates[-1]}），事件 {len(events) - n_month} 条精确日期 + {n_month} 条月份级')
    if gaps:
        print(f'  ✗ 缺口 {len(gaps)} 天（|涨跌|≥{THRESHOLD:.1%} 且 ±1 日无事件、无"后N天"标签覆盖）：')
        for d, mv in gaps:
            print(f'      {d}  {mv:+.2f}%')
    else:
        print(f'  ✓ 零缺口（全部 |涨跌|≥{THRESHOLD:.1%} 的交易日都有事件解释）')
    if offmarket:
        print(f'  ⚠ {len(offmarket)} 条事件落在休市日：{"、".join(offmarket)}（请人工确认日期）')
    return gaps


def main():
    total = 0
    for label, dfile, dvar, efile, evar, _ in ERAS:
        quotes = parse_quotes(JsArray(os.path.join(DATA, dfile), dvar))
        total += len(audit(label, quotes, load_events(os.path.join(DATA, efile), evar)))
    print()
    if total:
        print(f'结论：共 {total} 个缺口日。按 docs-v2/04 §3 联网调研成因并补录事件后，重跑本脚本至零缺口。')
        sys.exit(1)
    print('结论：两个时代覆盖审计均零缺口。')


if __name__ == '__main__':
    main()

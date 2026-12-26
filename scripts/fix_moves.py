#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
涨跌标签按行情数据重算（落实 SOP 红线"涨跌必须实算，禁止估"）
用法：
  python3 scripts/fix_moves.py           # 把所有"当天 / 后N天 ±x.xx%"标签改写成行情实算值（颜色同步）
  python3 scripts/fix_moves.py --check   # 只报告不写入；有不一致时退出码 1
口径：当天 = 事件日收盘/前收 - 1；后N天 = 事件日之后第 N 个交易日的日涨跌（docs-v2/04 §3.2）
不动的：定性标签（"小涨""震荡"等）、月份级条目、事件日不在行情里的标签（休市日发布）、
        "后N天"超出数据末尾的标签。
典型用法：新事件先写占位标签（如 当天 +0.00%），跑一遍本脚本得到真实数值，再跑 validate_data.py。
"""
import os
import sys

from _dataio import (DATA, ERAS, NUM_TAG, PRECISE, TAG, JsArray, color_of, fmt_move, move_pct,
                     parse_quotes, split_spans, tag_target, unquote)


def plan(label, dfile, dvar, efile, evar):
    """返回 (事件数组对象, {元素区间: 新文本}, 变更明细, 未校验标签说明)"""
    quotes = parse_quotes(JsArray(os.path.join(DATA, dfile), dvar))
    closes = [float(r[4]) for r in quotes]
    idx = {r[0]: i for i, r in enumerate(quotes)}
    ev = JsArray(os.path.join(DATA, efile), evar)
    repl, changes, skipped = {}, [], []
    for s, e in ev.spans():
        elem = ev.src[s:e]
        if not (elem.startswith('[') and elem.endswith(']')):
            continue
        f = ev.fields(s, e)
        if len(f) < 7:
            continue
        date = unquote(ev.text(f[1]))
        if not PRECISE.match(date):
            continue
        seq, title = unquote(ev.text(f[0])), unquote(ev.text(f[3]))
        i = idx.get(date)
        ms, me = f[6]
        moves = ev.src[ms:me]
        if i is None or not moves.startswith('['):
            continue
        new_moves = moves
        # 元素内多个标签从后往前替换，前面标签的区间才不会错位
        for a, b in reversed(split_spans(moves[1:-1])):
            ts, te = ms + 1 + a, ms + 1 + b
            raw = ev.src[ts:te]
            m = TAG.match(raw)
            if not m:
                continue
            tgt = tag_target(m.group(2), i)
            if not tgt:
                continue
            kind, j = tgt
            v = move_pct(closes, j)
            if v is None:
                skipped.append((seq, date, m.group(2)))
                continue
            new_raw = f'{{c:"{color_of(v)}",t:"{kind} {fmt_move(v)}"}}'
            if new_raw != raw:
                old = float(NUM_TAG.match(m.group(2)).group(3))
                changes.append((seq, date, title, m.group(2), f'{kind} {fmt_move(v)}',
                                (old > 0) != (v > 0) and round(old, 2) != round(v, 2)))
                new_moves = new_moves[:ts - ms] + new_raw + new_moves[te - ms:]
        if new_moves != moves:
            repl[(s, e)] = ev.src[s:ms] + new_moves + ev.src[me:e]
    return ev, repl, changes, skipped


def main():
    check = '--check' in sys.argv[1:]
    total = flips = 0
    for label, dfile, dvar, efile, evar, _ in ERAS:
        ev, repl, changes, skipped = plan(label, dfile, dvar, efile, evar)
        print(f'[{label}] {ev.rel}：{len(changes)} 处标签与行情不一致')
        for seq, date, title, old, new, flip in changes:
            mark = '  ⚠ 方向反转' if flip else ''
            print(f'  #{seq} {date} {title}：{old} → {new}{mark}')
        for seq, date, text in skipped:
            print(f'  （未校验 #{seq} {date} 的"{text}"：超出行情范围）')
        total += len(changes)
        flips += sum(1 for c in changes if c[5])
        if changes and not check:
            ev.write_spans(repl)
    if not total:
        print('全部涨跌标签与行情实算值一致。')
        return
    print(f'\n共 {total} 处不一致（其中 {flips} 处方向反转）。')
    if check:
        print('校验模式未写入；运行 python3 scripts/fix_moves.py 可按行情重算。')
        sys.exit(1)
    print(f'已按行情重算并写回；接着运行 python3 scripts/validate_data.py 复核。')


if __name__ == '__main__':
    main()

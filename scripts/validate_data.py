#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
数据文件校验（跨平台，仅 Python 3 标准库）
用途：更新数据 / 改代码后运行一次，确认数据结构、内容与各处写死计数都合法
用法：python3 scripts/validate_data.py      （任何操作系统；在仓库任意位置执行均可）
对应 docs-v2/04-DATA-UPDATE.md §5.1。检查项：
  1. JS 语法（策略按环境自动选择，见文末）
  2. 行情：日期严格递增、OHLC 数值自洽、头注释的交易日数与截止日期 = 实际
  3. 事件：序号 1..N 连续、类型合法、字段数 7~8、按时间正序、精确日期 ≤ 行情最后日期、标签格式合法
  4. 涨跌标签 = 行情实算值、颜色与符号一致（红线"涨跌必须实算"；不一致时跑 scripts/fix_moves.py）
  5. RULES：恰好 6 条（防截断），ev 证据序号都落在事件序号范围内
  6. 写死计数：index.html / README.md 里的交易日数、事件数、数据截止日期与实际一致
  7. 缓存版本参数：index.html 与 js/**/*.js 里的 ?v= 标签全局一致（混版本会让模块图崩溃）
JS 语法校验策略：
  - 环境里有 Node    → node --check 逐个校验 js/ 下全部文件（最严格）
  - macOS 且无 Node  → osascript -l JavaScript 真实求值三个数据文件
  - 两者都没有       → 退化为字符串感知的括号配平检查（能拦住截断/漏括号，拦不住全部语法错误）
退出码：0 = 通过（⚠ 警告不影响）；1 = 存在 ✗ 错误
"""
import glob
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter

from _dataio import (BASE, DATA, ERAS, MONTH, NUM_TAG, PAIRS, PRECISE, TAG, TYPES, JsArray,
                     color_of, move_pct, parse_quotes, split_spans, tag_target, unquote)

errors, warns = [], []
TOL = 0.0151  # 标签保留两位小数，允许的舍入误差
DATA_FILES = ('qqq-data.js', 'events.js', 'era-2020.js')


def err(msg):
    errors.append(msg)


def warn(msg):
    warns.append(msg)


def check_quotes(label, dfile, dvar):
    """行情：返回 (日期列表, 收盘价列表)"""
    arr = JsArray(os.path.join(DATA, dfile), dvar)
    rows = parse_quotes(arr)
    n = len(rows)
    print(f'✓ [{label}] {dvar}：{n} 个交易日（{rows[0][0]} ~ {rows[-1][0]}）')
    for k in range(1, n):
        if rows[k][0] <= rows[k - 1][0]:
            err(f'{arr.rel}: 日期未严格递增 {rows[k - 1][0]} → {rows[k][0]}')
    for d, o, h, l, c in rows:
        o, h, l, c = map(float, (o, h, l, c))
        if not (l <= min(o, c) and h >= max(o, c) and l > 0):
            err(f'{arr.rel}: {d} 的 OHLC 不自洽 O{o} H{h} L{l} C{c}')
    if dvar == 'QQQ_DATA':  # 默认时代行情头注释由 update_qqq.py 维护，格式固定
        m = re.search(r'// QQQ 日线数据：(\d+) 个交易日真实 OHLC（来源 [^，]+，更新至 (\d{4}-\d{2}-\d{2})）', arr.src)
        if not m:
            err(f'{arr.rel}: 头注释格式不符（update_qqq.py 依赖该格式维护计数）')
        elif (int(m.group(1)), m.group(2)) != (n, rows[-1][0]):
            err(f'{arr.rel}: 头注释写 {m.group(1)} 个交易日 / 至 {m.group(2)}，实际 {n} / {rows[-1][0]}')
    return [r[0] for r in rows], [float(r[4]) for r in rows]


def check_events(label, efile, evar, dates, closes):
    """事件：返回 (条数, 类型计数)"""
    arr = JsArray(os.path.join(DATA, efile), evar)
    idx = {d: i for i, d in enumerate(dates)}
    types, seqs, offmarket = Counter(), [], []
    bad_moves, unchecked, last_date, spans = [], 0, None, arr.spans()
    for s, e in spans:
        elem = arr.src[s:e]
        if not (elem.startswith('[') and elem.endswith(']')):
            err(f'{arr.rel}: 事件元素不是数组：{elem[:40]}…')
            continue
        f = arr.fields(s, e)
        if not 7 <= len(f) <= 8:
            err(f'{arr.rel}: 事件字段数为 {len(f)}（应为 7~8）：{elem[:40]}…')
            continue
        seq, date, typ = (unquote(arr.text(f[k])) for k in (0, 1, 2))
        if not seq.isdigit():
            err(f'{arr.rel}: 序号不是数字：{seq!r}')
            continue
        seqs.append(int(seq))
        if not (PRECISE.match(date) or MONTH.match(date)):
            err(f'{arr.rel}: #{seq} 日期格式无法识别：{date!r}')
        if typ not in TYPES:
            err(f'{arr.rel}: #{seq} 类型非法：{typ!r}')
        types[typ] += 1
        if not PRECISE.match(date):
            continue
        if date > dates[-1]:
            err(f'{arr.rel}: #{seq} 事件日期 {date} 晚于行情最后日期 {dates[-1]}（行情没更新就录了事件？）')
        if last_date and date < last_date:
            err(f'{arr.rel}: #{seq}（{date}）早于上一条事件（{last_date}）——事件必须按时间正序存储')
        last_date = date
        i = idx.get(date)
        if i is None:
            offmarket.append(f'#{seq} {date}')
        ms, me = f[6]
        if not arr.src[ms:me].startswith('['):
            err(f'{arr.rel}: #{seq} 第 7 字段不是涨跌数组')
            continue
        for a, b in split_spans(arr.src[ms + 1:me - 1]):
            raw = arr.src[ms + 1 + a:ms + 1 + b]
            m = TAG.match(raw)
            if not m:
                err(f'{arr.rel}: #{seq} 涨跌标签格式无法识别：{raw[:40]}')
                continue
            col, text = m.group(1), m.group(2)
            if col not in ('up', 'down', 'flat'):
                err(f'{arr.rel}: #{seq} 标签颜色非法：{col!r}')
            nm = NUM_TAG.match(text)
            if not nm:
                continue  # 定性标签（"小涨""震荡"等）不校验数值
            kind, j = tag_target(text, i) if i is not None else (None, None)
            v = move_pct(closes, j) if j is not None else None
            if v is None:
                unchecked += 1
                continue
            if abs(v - float(nm.group(3))) > TOL or color_of(v) != col:
                bad_moves.append(f'#{seq} {date}：{text}（c:{col}）实算 {kind} {v:+.2f}%（{color_of(v)}）')
    if seqs != list(range(1, len(spans) + 1)):
        err(f'{arr.rel}: 序号不连续——应为 1..{len(spans)}，实际开头 {seqs[:3]} … 结尾 {seqs[-3:]}')
    n = len(spans)
    detail = ' '.join(f'{t}×{c}' for t, c in sorted(types.items()))
    if bad_moves:
        err(f'{arr.rel}: {len(bad_moves)} 处涨跌标签与行情实算不一致（跑 python3 scripts/fix_moves.py 重算）：')
        for line in bad_moves[:12]:
            err(f'    {line}')
        if len(bad_moves) > 12:
            err(f'    … 其余 {len(bad_moves) - 12} 处见 python3 scripts/fix_moves.py --check')
    print(f'✓ [{label}] {evar}：{n} 条（{detail}），涨跌标签'
          + (f' {len(bad_moves)} 处不一致' if bad_moves else '全部与行情实算一致'))
    if offmarket:
        more = '…' if len(offmarket) > 6 else ''
        warn(f'{arr.rel}: {len(offmarket)} 条事件落在休市日（发布日=休市日属合法特例，请人工确认）：' + '、'.join(offmarket[:6]) + more)
    if unchecked:
        warn(f'{arr.rel}: {unchecked} 个数值标签无法校验（事件日不在行情内，或"后N天"超出数据末尾）')
    check_header(arr, n, types)
    return n, types


def check_header(arr, n, types):
    """头注释里的条数必须 = 实际（头注释与数组不一致是踩坑总库里的老问题）"""
    if arr.varname == 'EVENTS':
        m = re.search(r'// 宏观事件数据：(\d+) 条', arr.src)
        want = int(m.group(1)) if m else None
        if want != n:
            err(f'{arr.rel}: 头注释写 {want} 条事件，实际 {n} 条')
        return
    m = re.search(r'// 事件：(\d+) 条全量（(\d+) 非农 \+ (\d+) CPI \+ (\d+) FOMC \+ (\d+) GDP \+ (\d+) 财报季 \+ (\d+) 特殊）', arr.src)
    if not m:
        err(f'{arr.rel}: 头注释格式不符（应为"事件：N 条全量（a 非农 + b CPI + c FOMC + d GDP + e 财报季 + f 特殊）"）')
        return
    got = tuple(int(x) for x in m.groups())
    real = (sum(types.values()),) + tuple(types[t] for t in ('nfp', 'cpi', 'fomc', 'gdp', 'earn', 'special'))
    if got != real:
        err(f'{arr.rel}: 头注释计数 {got} 与实际 {real} 不一致（总数, 非农, CPI, FOMC, GDP, 财报季, 特殊）')


def check_rules(path, n_events):
    """RULES 恰好 6 条且 ev 引用合法；返回条数"""
    try:
        arr = JsArray(path, 'RULES')
    except (SystemExit, ValueError) as ex:
        err(f'js/data/events.js: RULES 块缺失或损坏（{ex}）——事件数组结尾的 }}]]]; 之后必须紧跟 6 条 RULES')
        return 0
    spans = arr.spans()
    if len(spans) != 6:
        err(f'{arr.rel}: RULES 有 {len(spans)} 条（应为 6 条——事件数组结尾的 }}]]]; 之后可能被截断）')
    ok = True
    for s, e in spans:
        obj = arr.src[s:e]
        name = re.search(r"no:'([^']+)'", obj)
        name = name.group(1) if name else '?'
        ev = re.search(r'ev:\[([0-9,\s]*)\]', obj)
        if not ev:
            err(f'{arr.rel}: {name} 没有 ev 证据列表')
            ok = False
            continue
        bad = [int(x) for x in ev.group(1).replace(' ', '').split(',') if x and not 1 <= int(x) <= n_events]
        if bad:
            err(f'{arr.rel}: {name} 的 ev 引用了不存在的事件序号 {bad}（有效范围 1..{n_events}）')
            ok = False
    if ok:
        print(f'✓ RULES：{len(spans)} 条，ev 证据序号均在 1..{n_events} 内')
    return len(spans)


def check_counts(n_quotes, n_events, last_date):
    """index.html / README.md 写死的交易日数、事件数、截止日期必须 = 实际"""
    hits = 0
    for rel in ('index.html', 'README.md'):
        text = open(os.path.join(BASE, rel), encoding='utf-8').read()
        for pat, real, name in ((r'(\d+)\s*个交易日', n_quotes, '交易日数'),
                                (r'(\d+)\s*条宏观事件', n_events, '事件数'),
                                (r'数据截至\s*(\d{4}-\d{2}-\d{2})', last_date, '数据截止日期')):
            for m in re.finditer(pat, text):
                hits += 1
                got = m.group(1) if isinstance(real, str) else int(m.group(1))
                if got != real:
                    err(f'{rel}: 写死的{name}为 {got}，实际 {real}（搜 "{m.group(0)}"）')
    if not hits:
        warn('index.html / README.md 里没有找到写死的计数文案（若已改为自动计算可忽略）')


def check_version():
    files = [os.path.join(BASE, 'index.html')] + sorted(glob.glob(os.path.join(BASE, 'js', '**', '*.js'), recursive=True))
    tags = Counter()
    for p in files:
        tags.update(re.findall(r'\?v=([0-9A-Za-z]+)', open(p, encoding='utf-8').read()))
    if not tags:
        err('没有找到任何 ?v= 缓存版本参数')
    elif len(tags) > 1:
        err(f'缓存版本号混用 {dict(tags)}——新旧模块混载会让页面崩溃，跑 python3 scripts/bump_version.py 统一')
    else:
        print(f'✓ 缓存版本参数：{len(files)} 个文件共 {sum(tags.values())} 处，全部为 ?v={next(iter(tags))}')


def unbalanced(src):
    """整文件括号配平检查（忽略字符串与 // 行注释）；正常返回 None，否则返回错误说明。"""
    stack, quote, esc, i = [], '', False, 0
    code = re.sub(r'^\s*//.*$', '', src, flags=re.M)
    while i < len(code):
        c = code[i]
        if quote:
            if esc:
                esc = False
            elif c == '\\':
                esc = True
            elif c == quote:
                quote = ''
        elif c in '"\'':
            quote = c
        elif c in '[{':
            stack.append(c)
        elif c in ']}':
            if not stack or stack.pop() != PAIRS[c]:
                return f'第 {i} 个字符处括号不匹配'
        i += 1
    return None if not stack else f'文件结尾还有 {len(stack)} 个括号未闭合'


def check_syntax(js_counts):
    js_files = sorted(glob.glob(os.path.join(BASE, 'js', '**', '*.js'), recursive=True))
    node = shutil.which('node')
    if node:
        bad = []
        for p in js_files:
            r = subprocess.run([node, '--check', p], capture_output=True, text=True)
            if r.returncode != 0:
                last = r.stderr.strip().splitlines()[-1] if r.stderr.strip() else '语法错误'
                bad.append(f'{os.path.relpath(p, BASE)}: {last}')
        for b in bad:
            err(f'JS 语法错误 {b}')
        print(f'✓ JS 语法：node --check {len(js_files)} 个文件' + (f'，{len(bad)} 个报错' if bad else ''))
        return
    if platform.system() == 'Darwin' and shutil.which('osascript'):
        parts = [re.sub(r'export const ', 'var ', open(os.path.join(DATA, rel), encoding='utf-8').read())
                 for rel in DATA_FILES]
        parts.append('JSON.stringify({QQQ_DATA: QQQ_DATA.length, EVENTS: EVENTS.length, RULES: RULES.length, '
                     'QQQ_DATA_2020: QQQ_DATA_2020.length, EVENTS_2020: EVENTS_2020.length})')
        with tempfile.NamedTemporaryFile('w', suffix='.js', encoding='utf-8', delete=False) as fp:
            fp.write('\n'.join(parts))
            tmp = fp.name
        try:
            r = subprocess.run(['osascript', '-l', 'JavaScript', tmp], capture_output=True, text=True, timeout=120)
        finally:
            os.unlink(tmp)
        if r.returncode != 0:
            err(f'数据文件无法被 JS 引擎求值：{r.stderr.strip()[:300]}')
            return
        got = json.loads(r.stdout.strip())
        if got != js_counts:
            err(f'JS 求值得到的条数 {got} 与解析结果 {js_counts} 不一致')
            return
        print('✓ JS 语法：macOS JavaScriptCore 真实求值 3 个数据文件，条数与解析一致（js/core 未做语法校验）')
        return
    bad = []
    for rel in DATA_FILES:
        why = unbalanced(open(os.path.join(DATA, rel), encoding='utf-8').read())
        if why:
            bad.append(f'js/data/{rel}: {why}')
    for b in bad:
        err(f'JS 括号不配平 {b}')
    print('✓ JS 语法：仅括号配平检查（本机无 Node、非 macOS）——能拦住截断/漏括号，拦不住全部语法错误'
          + (f'，{len(bad)} 个文件报错' if bad else ''))


def run():
    js_counts, cur = {}, None
    print('== 数据文件')
    for label, dfile, dvar, efile, evar, has_rules in ERAS:
        dates, closes = check_quotes(label, dfile, dvar)
        n, types = check_events(label, efile, evar, dates, closes)
        js_counts[dvar], js_counts[evar] = len(dates), n
        if has_rules:  # 默认时代：含 RULES，且 index.html / README 写死的是它的计数
            js_counts['RULES'] = check_rules(os.path.join(DATA, efile), n)
            cur = (len(dates), n, dates[-1])
    print('== 写死计数与缓存版本参数')
    check_counts(*cur)
    check_version()
    print('== JS 语法')
    check_syntax(js_counts)


def main():
    try:
        run()
    except (ValueError, SystemExit) as ex:
        print(f'\n✗ 数据文件解析失败（多半是被截断或改坏了）：{ex}')
        sys.exit(1)
    print()
    for w in warns:
        print(f'⚠ {w}')
    for e in errors:
        print(f'✗ {e}')
    if errors:
        print(f'\n校验未通过：{len(errors)} 项错误，{len(warns)} 项警告')
        sys.exit(1)
    print(f'\n校验通过（{len(warns)} 项警告）。')


if __name__ == '__main__':
    main()

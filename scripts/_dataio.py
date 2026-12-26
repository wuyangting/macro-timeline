#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
数据文件解析工具 —— scripts/ 内各脚本共用（仅 Python 3 标准库，不依赖 Node）
对 js/data/*.js 里的 `export const X = [...]` 做字符串感知的括号配平解析：
字符串内的括号/逗号/引号（含 \\ 转义）不会被误判；文件被截断或括号错配时直接报错。
"""
import os
import re

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(BASE, 'js', 'data')

TYPES = {'nfp', 'cpi', 'fomc', 'gdp', 'earn', 'special'}
PRECISE = re.compile(r'^\d{4}-\d{2}-\d{2}$')            # 精确日期
MONTH = re.compile(r'^\d{4}-\d{2}(上旬|中旬|下旬)?$')   # 月份级条目（财报季等）
ROW = re.compile(r'\["(\d{4}-\d{2}-\d{2})",([\d.]+),([\d.]+),([\d.]+),([\d.]+)\]')
TAG = re.compile(r'^\{c:"([a-z]+)",t:"([^"]*)"\}$')
NUM_TAG = re.compile(r'^(当天|后(\d+)天)\s*([+-]?\d+\.\d+)%$')

# 两个时代：(标签, 行情文件, 行情变量, 事件文件, 事件变量, 事件文件是否含 RULES)
ERAS = [
    ('默认时代', 'qqq-data.js', 'QQQ_DATA', 'events.js', 'EVENTS', True),
    ('era-2020', 'era-2020.js', 'QQQ_DATA_2020', 'era-2020.js', 'EVENTS_2020', False),
]
PAIRS = {']': '[', '}': '{'}


def match_close(src, start):
    """src[start] 必须是 [ 或 {；返回与之配对的闭合括号下标。括号错配/不配平抛 ValueError。"""
    stack, quote, esc, i = [], '', False, start
    while i < len(src):
        c = src[i]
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
                raise ValueError(f'第 {i} 个字符处括号不匹配（多了 {c}）')
            if not stack:
                return i
        i += 1
    raise ValueError('括号不配平（文件可能被截断）')


def split_spans(src):
    """把数组体（不含最外层括号）按顶层逗号切成元素，返回 [(起, 止)]；字符串与嵌套括号内的逗号不切。"""
    spans, depth, quote, esc, start, i = [], 0, '', False, 0, 0
    while i < len(src):
        c = src[i]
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
            depth += 1
        elif c in ']}':
            depth -= 1
        elif c == ',' and depth == 0:
            spans.append((start, i))
            start = i + 1
        i += 1
    if src[start:].strip():
        spans.append((start, len(src)))
    return spans


def unquote(s):
    s = s.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in '"\'':
        return s[1:-1]
    return s


class JsArray:
    """文件里的一个 `export const VAR = [...]`：记录它在源码中的精确区间，可按元素原位改写。"""

    def __init__(self, path, varname):
        self.path = path
        self.rel = os.path.relpath(path, BASE)
        self.varname = varname
        self.src = open(path, encoding='utf-8').read()
        m = re.search(r'export const ' + re.escape(varname) + r'\s*=\s*\[', self.src)
        if not m:
            raise SystemExit(f'{self.rel}: 未找到 export const {varname}')
        self.start = m.end() - 1                      # '[' 的位置
        self.end = match_close(self.src, self.start)  # ']' 的位置

    @property
    def body(self):
        """最外层括号之间的文本"""
        return self.src[self.start + 1:self.end]

    def spans(self):
        """各元素在文件源码中的区间 [(起, 止)]"""
        off = self.start + 1
        return [(off + s, off + e) for s, e in split_spans(self.body)]

    def fields(self, s, e):
        """事件元素 [起, 止) → 其顶层字段在文件源码中的区间列表"""
        inner = self.src[s + 1:e - 1]
        off = s + 1
        return [(off + a, off + b) for a, b in split_spans(inner)]

    def text(self, span):
        return self.src[span[0]:span[1]]

    def write_spans(self, repl):
        """repl: {元素区间: 新文本}；原位替换后写回文件（区间之外一个字符都不动）。"""
        src = self.src
        for span in sorted(repl, reverse=True):
            src = src[:span[0]] + repl[span] + src[span[1]:]
        open(self.path, 'w', encoding='utf-8').write(src)
        self.src = src


def parse_quotes(arr):
    """行情数组 → [(日期, 开, 高, 低, 收)]；元素数与可解析行数不一致即报错（防脏行）。"""
    rows = ROW.findall(arr.body)
    n = len(arr.spans())
    if not rows:
        raise SystemExit(f'{arr.rel}: {arr.varname} 未解析到数据行')
    if n != len(rows):
        raise SystemExit(f'{arr.rel}: {arr.varname} 有 {n} 个元素但只解析出 {len(rows)} 行，存在格式异常的行')
    return rows


def move_pct(closes, j):
    """第 j 个交易日的日涨跌（%）：收盘/前收 - 1。j=0 无前收、j 越界时返回 None。"""
    if j <= 0 or j >= len(closes):
        return None
    return (closes[j] / closes[j - 1] - 1) * 100


def fmt_move(v):
    return f'{v:+.2f}%'


def color_of(v):
    r = round(v, 2)
    return 'up' if r > 0 else 'down' if r < 0 else 'flat'


def tag_target(text, i):
    """涨跌标签 → (标签类型原文, 对应交易日下标)。非"当天/后N天"数值标签返回 None。

    当天 = 事件日；后N天 = 事件日之后第 N 个交易日（docs-v2/04 §3.2）。
    """
    m = NUM_TAG.match(text)
    if not m:
        return None
    return m.group(1), i + (int(m.group(2)) if m.group(2) else 0)

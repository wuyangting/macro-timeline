#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
QQQ 日线数据增量更新脚本
用途：抓取 stockanalysis.com 最新 QQQ 日线 OHLC，增量追加到 js/data/qqq-data.js
用法：python3 scripts/update_qqq.py
说明：
- 只追加、不改历史数据；自动校验新旧数据衔接（重叠日收盘价必须一致）
- 日期严格递增、自动跳过节假日/周末（API 只返回交易日）
- 宏观事件（events.js）需要人工调研，本脚本不处理；完整流程见 docs/DATA_UPDATE_GUIDE.md
"""
import json
import re
import sys
import urllib.request

DATA_FILE = "js/data/qqq-data.js"
API_URL = "https://stockanalysis.com/api/symbol/s/QQQ/history?range=3M&period=Daily"
ROW_RE = re.compile(r'\["(\d{4}-\d{2}-\d{2})",([\d.]+),([\d.]+),([\d.]+),([\d.]+)\]')


def fetch_latest():
    """抓取 stockanalysis.com 近1月日线，返回 {date: (o,h,l,c)}，按日期升序"""
    req = urllib.request.Request(
        API_URL,
        # 2026-09 实测：简短 UA 会被 stockanalysis.com 403，需要完整浏览器头
        headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.load(resp)
    if payload.get("status") != 200:
        raise SystemExit(f"API 返回异常: {payload.get('status')}")
    days = {}
    for d in payload["data"]:
        # a=复权收盘；本项目历史数据用未复权收盘 c，保持一致
        days[d["t"]] = (d["o"], d["h"], d["l"], d["c"])
    return dict(sorted(days.items()))


def main():
    src = open(DATA_FILE, encoding="utf-8").read()
    existing = ROW_RE.findall(src)
    if not existing:
        raise SystemExit("未在数据文件中解析到任何行，请检查 ROW_RE 正则")
    last_date, last_close = existing[-1][0], float(existing[-1][4])
    print(f"本地数据：{len(existing)} 个交易日，最新 {last_date}（收盘 {last_close}）")

    latest = fetch_latest()
    if last_date not in latest:
        # API range=1M 通常覆盖一个月；若本地太旧导致无重叠，需加大 range
        raise SystemExit(
            f"API 返回数据未覆盖本地最新日期 {last_date}，"
            "请调大脚本中的 range 参数（如 3M）后重试"
        )
    # 衔接校验：重叠日收盘价必须一致（确认数据源未变、无复权口径漂移）
    api_close = round(float(latest[last_date][3]), 2)
    if abs(api_close - last_close) > 0.02:
        raise SystemExit(
            f"衔接校验失败：{last_date} 本地收盘 {last_close} vs API 收盘 {api_close}，"
            "数据源口径可能变化，请人工核对后再继续"
        )
    print(f"衔接校验通过：{last_date} 收盘 {last_close} 与 API 一致")

    new_rows = [(d, ohlc) for d, ohlc in latest.items() if d > last_date]
    if not new_rows:
        print("已是最新，无需更新。")
        return

    rows_js = ",".join(
        json.dumps([d, o, h, l, c], separators=(",", ":")) for d, (o, h, l, c) in new_rows
    )
    assert src.rstrip().endswith("];"), "文件结尾格式异常"
    # 去掉结尾 '];'，追加新行后补回
    src = src.rstrip()[:-2] + "," + rows_js + "];"
    total = len(existing) + len(new_rows)
    src = re.sub(
        r"// QQQ 日线数据：\d+ 个交易日真实 OHLC（来源 stockanalysis.com[^)]*）",
        f"// QQQ 日线数据：{total} 个交易日真实 OHLC（来源 stockanalysis.com，更新至 {new_rows[-1][0]}）",
        src,
    )
    open(DATA_FILE, "w", encoding="utf-8").write(src)
    for d, (o, h, l, c) in new_rows:
        print(f"  + {d}  O:{o} H:{h} L:{l} C:{c}")
    print(f"完成：共 {total} 个交易日，覆盖至 {new_rows[-1][0]}")
    print("提醒：别忘了同步更新事件数据和 index.html/README/docs 里的数量（见 docs/DATA_UPDATE_GUIDE.md）")


if __name__ == "__main__":
    try:
        main()
    except urllib.error.URLError as e:
        raise SystemExit(f"网络请求失败：{e}")

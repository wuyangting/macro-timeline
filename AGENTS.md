# AGENTS.md — 给任何 AI 代理 / 协作者的入口

本文件只做指路和立规矩，细节都在 `docs-v2/`。读完本页约一分钟，再按任务读对应文档。
项目知识全部记录在仓库文件里，不依赖任何特定 AI 的记忆——换谁接手都从这里开始。

## 这是什么

纯静态网页：美股宏观事件 × QQQ 日线走势对照（2024–2026，另含 2021-11~2023 历史时代）。
零构建、零运行时依赖、不需要任何 API key。

## 按任务读什么

| 要做的事 | 读 |
|---|---|
| 了解项目全貌、当前状态、待办 | `docs-v2/01-OVERVIEW.md` |
| 更新数据 | `docs-v2/04-DATA-UPDATE.md`（照做即可，任何操作系统） |
| 改代码 | `docs-v2/02-ARCHITECTURE.md`，动手前扫一眼 `docs-v2/03-HISTORY.md` §五 踩坑总库 |
| 查为什么这样设计、历史决策 | `docs-v2/03-HISTORY.md` |
| 规划新功能 | `docs-v2/05-ROADMAP.md` |
| 查某条涨跌标签为什么变过 | `docs-v2/CHANGELOG-move-labels.md` |

`docs/` 是冻结的旧版文档，不要照它操作。

## 红线（违反即返工）

1. 行情必须是真实历史数据，禁止模拟、插值、补假数据。
2. 事件上的涨跌必须由 `scripts/fix_moves.py` 从行情实算，禁止手写或估算。
3. 事件内容不能凭记忆编：日期、数字、市场反应都要联网核实，信源遵守 `04` §3.1 的白名单；拿不到原文链接就留空，禁止编造 URL。
4. 每次数据或代码改动，提交前必须通过 `python3 scripts/validate_data.py` 和 `python3 scripts/coverage_audit.py`。
5. 改了会被浏览器加载的文件（`index.html`、`css/`、`js/`），提交前跑 `python3 scripts/bump_version.py`。

## 常用命令

全部脚本只依赖 Python 3 标准库。

```bash
python3 -m http.server 8080            # 本地预览 → http://localhost:8080/（不能直接双击 index.html）
python3 scripts/update_qqq.py          # 行情增量更新
python3 scripts/fix_moves.py           # 涨跌标签按行情实算（加 --check 只报告不写入）
python3 scripts/coverage_audit.py      # 覆盖审计：|涨跌|≥2.5% 的交易日必须有事件解释
python3 scripts/bump_version.py        # 缓存版本号统一升级
python3 scripts/validate_data.py       # 一键校验，提交前的最后一道关
```

## 协作约定（项目所有者的要求）

- 事件密度要跨年度均衡：不能某一年标签很丰富、另几年很稀疏。
- 做完要说清楚改了哪些文件、怎么验证的，流程可复现。
- 待拍板事项（见 `docs-v2/01-OVERVIEW.md` §八）不要替所有者决定。
- 文档不做压缩式精简；要删旧文档，先给出完整的取舍论证。
- 交付前把必要的验证做足；验证通过并交付后，不要自行追加额外的验证或扩展任务（所有者在意额度消耗）。

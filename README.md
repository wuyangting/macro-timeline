# Macro Timeline · 宏观事件 × QQQ 全景对照

> 2024–2026 美股宏观事件与纳斯达克100(QQQ)日线全景对照 · 纯静态模块化前端项目 · 零构建依赖

[![零依赖](https://img.shields.io/badge/dependencies-0-blue)](.)
[![ES Modules](https://img.shields.io/badge/ES-Modules-yellow)](.)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

## 功能特性

- **730 个交易日真实 QQQ OHLC**（来源 stockanalysis.com，覆盖至 2026-11-27）
- **150 条宏观事件** 叠加在 K线图上（FOMC/CPI/非农/GDP/财报/特殊）
- **TradingView 风格交互**：拖动平移、滚轮缩放、十字线、悬停浮窗（含当日事件标签，悬停/点击 K 线直达事件详情）
- **区间裁剪**：可视化选择回测区间，自动跳转到放大视图
- **模拟回测**：一次性买入 QQQ，逐日复利计算，支持通胀调整指标
- **回撤分析**：5% 档位分级 + 修复强度 + 回撤→修复因果链视图
- **时代切换 Tab**：近三年（默认）/ 2020-23 历史一键切换，图表/事件/统计/表格/回测联动
- **六大交易规律卡片**：结论先行，证据后置，点击展开（基于近三年时代）
- **编辑风格设计**：暖黑底 + 衬线字体大标题 + 极细线条分隔
- **涨跌全部实算**：事件上的涨跌标签由脚本从行情数据计算并强制校验，不手写、不估算

## 项目结构

```
macro-timeline/
├── index.html              # 入口 HTML（CSS/JS 全部外链，均为相对路径）
├── package.json            # type=module（让 Node 也能解析 .js 为 ES Module）
├── README.md
├── AGENTS.md               # 给任何 AI 代理 / 协作者的入口：按任务读什么、红线、常用命令
├── LICENSE
│
├── docs-v2/                # ★ 现行文档（七件套，对任何 AI 模型 / 工具友好）
│   ├── README.md           #   索引 + 阅读路径（接手先读 01 → 02）
│   ├── 01-OVERVIEW.md      #   项目总览：是什么、怎么跑、当前快照、文件地图
│   ├── 02-ARCHITECTURE.md  #   数据契约、模块参考、关键算法
│   ├── 03-HISTORY.md       #   演进四阶段、版本总表、踩坑总库
│   ├── 04-DATA-UPDATE.md   #   数据更新 SOP（"更新下最新数据"照做即可）
│   ├── 05-ROADMAP.md       #   功能路线
│   ├── 06-APPENDIX-PROMPT-V1.md # v1 生成提示词（历史档案）
│   └── CHANGELOG-move-labels.md # 审计记录：涨跌标签重算逐条新旧对照
│
├── docs/                   # 旧版文档（已冻结；内容已收编进 docs-v2，待清理）
│   ├── PROJECT_OVERVIEW.md #   项目总览（跨模型交接文档，快速上手）
│   ├── PROJECT_CHARTER.md  #   项目宪章（演进历史 + 版本记录 + 踩坑总结）
│   ├── FEATURE_BLUEPRINT.md#   功能蓝图（竞品对标挖掘 + P0/P1/P2 规划）
│   └── prompt-for-other-model.md # 早期单文件版本的生成提示词（历史参考）
│
├── scripts/                # 数据维护脚本（仅 Python 3 标准库，macOS / Linux 通用）
│   ├── update_qqq.py       #   行情增量更新（衔接校验、只追加）
│   ├── fix_moves.py        #   涨跌标签按行情实算（禁止手算或估算）
│   ├── coverage_audit.py   #   覆盖审计（|涨跌|≥2.5% 的交易日必须有事件解释）
│   ├── validate_data.py    #   一键校验（结构 / 标签 / RULES / 计数 / 版本号 / JS 语法）
│   ├── bump_version.py     #   缓存版本号 ?v= 统一升级
│   └── _dataio.py          #   上面各脚本共用的数据文件解析工具
│
├── css/                    # CSS 分层（按职责拆 7 个文件）
│   ├── tokens.css          # ① 设计令牌（CSS 变量：颜色/字体/间距）
│   ├── base.css            # ② 基础（reset、body、容器、页脚）
│   ├── layout.css          # ③ 布局（头部、数据带、页面导航、章节标题）
│   ├── components.css      # ④ 组件（按钮、统计、表格、弹窗、文档卡、规律卡）
│   ├── chart.css           # ⑤ 图表区（K线容器、事件标注、tooltip）
│   ├── backtest.css        # ⑥ 回测区（指标卡、Tab、回撤链）
│   └── responsive.css      # ⑦ 响应式 + 页面加载动效
│
└── js/
    ├── main.js             # 入口：组装模块 + 初始化 + 时代切换
    ├── data/               # 数据层（只读常量）
    │   ├── qqq-data.js     #   QQQ OHLC 数据（730 条，默认时代）
    │   ├── events.js       #   宏观事件(150) + 交易规律(6)
    │   └── era-2020.js     #   历史时代数据集 2021-11~2023（525 根K线 + 121 事件全量）
    └── core/               # 业务模块（关注点分离）
        ├── store.js        #   全局状态管理（DOM 引用 + 数据派生 + 可变状态 + 时代切换）
        ├── geometry.js     #   坐标映射纯函数（idx↔pixel, date→idx）
        ├── chart.js        #   Canvas 绘图引擎（K线、网格、十字线、tooltip）
        ├── markers.js      #   图表事件标注层（按钮 + 竖线 + 防重叠）
        ├── modal.js        #   事件详情弹窗
        ├── interaction.js  #   交互层（拖动/缩放/选区/工具栏/键盘）
        ├── table.js        #   表格 + 统计 + 筛选搜索
        ├── backtest.js     #   回测引擎（复利计算 + 回撤分析 + 资金曲线）
        └── rules.js        #   交易规律卡片
```

## 文档

**现行文档在 `docs-v2/`**（七件套，入口 [docs-v2/README.md](docs-v2/README.md)）。

| 文档 | 用途 |
|---|---|
| [docs-v2/01-OVERVIEW.md](docs-v2/01-OVERVIEW.md) | **接手项目先读**——是什么、怎么跑、当前快照、文件地图 |
| [docs-v2/04-DATA-UPDATE.md](docs-v2/04-DATA-UPDATE.md) | **更新数据照做**——自包含的数据更新 SOP（5 步、脚本、校验） |
| [docs-v2/02-ARCHITECTURE.md](docs-v2/02-ARCHITECTURE.md) | 数据契约、模块参考、关键算法（改代码之前读） |
| [docs-v2/03-HISTORY.md](docs-v2/03-HISTORY.md) | 演进历史、版本总表、踩坑总库 |
| [docs-v2/05-ROADMAP.md](docs-v2/05-ROADMAP.md) | 功能路线 |

下表的 `docs/` 是 2026-08 之前的旧版，已冻结不再更新（内容已收编进 docs-v2），仅供参考：

| 文档 | 用途 |
|---|---|
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | 项目总览——供任何 AI 模型/工具接手时快速理解全貌 |
| [docs/PROJECT_CHARTER.md](docs/PROJECT_CHARTER.md) | 项目宪章——完整演进历史、版本记录、数据来源与踩坑总结 |
| [docs/FEATURE_BLUEPRINT.md](docs/FEATURE_BLUEPRINT.md) | 功能蓝图——竞品对标挖掘出的待办功能与优先级路线 |
| [docs/prompt-for-other-model.md](docs/prompt-for-other-model.md) | 早期单文件版本生成提示词（历史参考，当前为模块化架构） |
| [docs/DATA_UPDATE_GUIDE.md](docs/DATA_UPDATE_GUIDE.md) | 旧版数据更新手册（已被 docs-v2/04 取代） |

## 模块依赖图（无循环）

```
data ──┬── qqq-data.js       ← 默认时代行情
       ├── events.js         ← 默认时代事件 + RULES
       └── era-2020.js       ← 历史时代行情 + 事件

core ──┬── store.js           ← 依赖 data（唯一状态出口；setEra 切换时代）
       ├── geometry.js        ← 依赖 store
       ├── modal.js           ← 依赖 store
       ├── chart.js           ← 依赖 store, geometry, modal
       ├── markers.js         ← 依赖 store, geometry, modal
       ├── table.js           ← 依赖 store, modal, markers
       ├── backtest.js        ← 依赖 store
       ├── rules.js           ← 依赖 data（固定读默认时代）
       └── interaction.js     ← 依赖 store, geometry, chart, markers, modal

main.js ← 组装以上模块（interaction 为副作用导入）
```

**设计原则**：
- `store.js` 是唯一可变状态出口（导出可变 `state` 对象）
- 所有 DOM 引用集中在 `store.js`，模块通过 import 复用
- 纯函数（坐标映射）独立成 `geometry.js`，避免循环依赖
- 副作用模块（interaction / modal / backtest init）顶层即绑定事件

## 运行

### 方式 1：任意静态服务器（推荐）

```bash
# 在项目根目录执行
python3 -m http.server 8080

# 然后访问 http://localhost:8080/
```

### ⚠️ 注意：不能直接双击 `index.html`！

本项目使用 **ES Modules** 架构。浏览器出于安全策略，在 `file://` 协议下会**禁止模块跨文件加载**（CORS），
因此直接双击打开 `index.html` 会**没有数据（空白）**。

页面已内置检测：如果检测到 `file://` 打开，会显示一个提示弹层，指引你启动本地服务器。

没有构建步骤、没有运行时依赖、不需要任何 API key；资源全部是相对路径，所以托管在子路径下
（如 GitHub Pages 的 `/<用户名>/<仓库名>/`）也能直接打开。

### 验证

```bash
python3 scripts/validate_data.py   # 数据结构 / 涨跌标签 / RULES / 写死计数 / 版本号 / JS 语法
```

## 更新数据

完整流程见 [docs-v2/04-DATA-UPDATE.md](docs-v2/04-DATA-UPDATE.md)（自包含，任何机器照做即可），骨架是：

```bash
python3 scripts/update_qqq.py       # ① 行情增量更新
                                    # ② 联网调研、补录宏观事件（涨跌标签先写占位值）
python3 scripts/fix_moves.py        # ③ 涨跌标签按行情实算
python3 scripts/coverage_audit.py   # ④ 覆盖审计：|涨跌|≥2.5% 的交易日必须有事件解释
                                    # ⑤ 同步 index.html / README / docs-v2 里的计数
python3 scripts/bump_version.py     # ⑥ 缓存版本号统一升级
python3 scripts/validate_data.py    # ⑦ 一键校验，通过后再提交
```

## 数据来源

- **QQQ OHLC**：stockanalysis.com（Yahoo Finance 备份）
- **宏观事件**：BLS（就业/CPI）、BEA（GDP）、美联储（FOMC）、CNBC/新华社/东方财富（财报/特殊事件）

## 设计风格

参考了 `归藏 PPT Skill` 的设计哲学：**克制优于炫技，结构优于装饰**。
- 暖黑底色（`#171512`）替代纯黑，奶白文字
- 衬线字体（Playfair Display + Noto Serif SC）用于大标题
- 金色 `#c9a84c` 仅作锚点（顶部 1px 微光、激活态、关键数字）
- 无圆角或 2-8px 圆角，无阴影或极淡阴影
- 7 层 CSS 分层，每层职责清晰
- 3 个加载动效元素（header / 数据带 / 图表）

## License

MIT

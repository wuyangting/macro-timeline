# 02 · 技术架构与模块参考

> 面向要改代码的人（或 AI）。每个模块的行为、关键算法、易错点都以 v3.2 源码为准逐条核对过。
> 数据文件的格式契约在 §2；只改数据不动代码的话，看 §2 + [04-DATA-UPDATE.md](04-DATA-UPDATE.md) 就够了。

---

## 1. 架构总则

- **零构建、零运行时依赖、零网络请求**：ES Modules 直出，浏览器原生加载；页面运行时没有任何 fetch/XHR（数据全部内联）。字体是唯一外链（Google Fonts）。
- **Canvas 做图，DOM 做标注**：K线/网格/十字线用 Canvas 全量重绘；事件按钮/竖线用 DOM 绝对定位层（`#eventBar`），每次视图变化后重建。
- **单一状态源**：`store.js` 导出唯一的可变 `state` 对象，模块间不互相持有状态。
- **绘制模型**：任何交互（拖动/缩放/悬停）都直接调 `draw()` 全量重绘 Canvas + `placeEventMarkers()` 重建标注层。667 个点的全量重绘成本可接受，没有做脏矩形/增量绘制——引入增量绘制前先看 §10 的性能注记。

### 启动流程（main.js）

```
副作用导入 interaction.js（绑定 canvas/工具栏/键盘事件）
→ fillQuoteStrip() → renderStats() → renderTable() → renderRules()
→ initBacktest()（含默认参数自动跑一次回测）→ initPageNav()
→ 默认视图 = 最后 120 个交易日 → resize() → placeEventMarkers()
```

---

## 2. 数据契约（js/data/）

### 2.1 qqq-data.js

```js
export const QQQ_DATA = [["2024-01-02",405.84,406.09,400.24,402.59], ...];
// [日期, 开, 高, 低, 收]，默认时代共 730 条；历史时代在 era-2020.js（QQQ_DATA_2020，525 条）
```

- **严格按日期递增**；缺失日 = 美股法定节假日，正常，**不要补假数据**
- 收盘价是**未复权**口径（对应 stockanalysis.com API 的 `c` 字段，不是复权的 `a` 字段）——换数据源时必须校验重叠日收盘一致（容差 0.02），防止口径漂移
- 头注释里的交易日数和截止日期由 `scripts/update_qqq.py` 自动维护

### 2.2 events.js · EVENTS

```js
[序号, "YYYY-MM-DD", "类型", "标题", "核心数据", "市场逻辑", [{c:"up",t:"当天 +0.73%"}, ...]]
//   0        1          2       3         4          5                    6
```

| 字段 | 约定 |
|---|---|
| 序号 | 全局连续 1..N，RULES 的 `ev` 靠它回链证据 |
| 日期 | 精确日期或模糊格式（`"2026-08中旬"`、`"2026-10"`），见 §4 geometry.dateToIdx |
| 类型 | 6 种：`nfp` / `cpi` / `fomc` / `gdp` / `earn` / `special`（决定按钮/标签颜色类名） |
| 标题/核心数据 | 支持 `<b>` 加粗（innerHTML 渲染）；modal 里逻辑字段是 textContent，天然防注入 |
| 涨跌数组 | `c` 取 `up`/`down`/`flat`；标签对象键名不加引号：`{c:"up",t:"当天 +0.73%"}`；**数字必须从 QQQ 数据实算**，禁止估算——口径：`当天` = 收盘/前日收盘 − 1，`后N天` = 事件日之后第 N 个交易日的当日涨跌（非累计）；统一由 `scripts/fix_moves.py` 写入、`validate_data.py` 校验；无单日对应的汇总事件（财报季）给 `[]` |

**文件结构陷阱**：EVENTS 数组结尾是 `}]]];`（三层括号 = 涨跌数组 + 事件 + 数组），**其后紧跟 `export const RULES`**。往数组末尾插事件时一旦切片不当就会把 RULES 整块删掉（v3.2 更新时真实发生过，靠 git 恢复）。稳妥做法见 [04-DATA-UPDATE.md §3.3](04-DATA-UPDATE.md)。

### 2.3 events.js · RULES

```js
{ no:'RULE 01', title:'...', concl:'...<b>...</b>...',
  metrics:[{v:'100%', l:'当周下跌率', c:''}],   // c: '' | 'up' | 'down'
  ev:[8,39,71] }                               // 引用 EVENTS 序号
```

新增重要事件后检查是否要更新相关规律的结论/指标/证据。rules.js 渲染证据行时，用正则 `(-?\d+(?:\.\d+)?)%` 从证据事件涨跌数组的**第一个标签文本**里提取数字决定红绿——所以证据事件最好把"当天 ±x.xx%"放在涨跌数组首位，且格式规范。

---

## 2bis. 时代机制（2026-11-28 v3.4）

数据层可含多个**时代数据集**：`qqq-data.js + events.js`（默认时代「近三年」）与 `era-2020.js`（`QQQ_DATA_2020` + `EVENTS_2020`，独立编号 1..N）。

- **store.js** 维护 `ERAS` 注册表并把派生数组（`dates/opens/highs/lows/prices/totalLen/basePrice/events`）声明为 `export let`——`setEra(key)` 重赋值后，**ES Module 活绑定**让 geometry/chart/markers/interaction/backtest 自动拿到新时代数据（这些模块零改动）。
- **table/modal/markers** 一律从 store 读 `events`（当前时代事件），不从 data 直读。
- **rules.js 例外**：六大规律固定使用默认时代 EVENTS（import 自 data），非默认时代由 main.js 隐藏 `#rulesBox` 并显示 `#rulesHint`。
- **main.js `applyEra(key)`** 负责触发全部重绘：fillQuoteStrip/renderStats/renderTable/eraRange 标题/规律可见性/resize/placeEventMarkers/`resetBacktestEra()`（回测输入重设为时代范围并自动重算）。
- **新增时代数据集的步骤**：data 层加文件 → store.js `ERAS` 注册 → index.html era-btn → 完成。
- ⚠️ **禁止把 store 的派生绑定解构到模块顶层 const**——解构会冻结活绑定。

## 3. store.js — 全局状态

**导出**：DOM 引用（`canvas/ctx/wrap/eventBar/tooltip`）、图表内边距 `PAD = {l:56, r:52, t:24, b:28}`、派生只读数组（`dates/opens/highs/lows/prices/totalLen/basePrice`，`basePrice` = 首日收盘，是右侧 Y 轴涨跌幅的基准）、可变 `state`。

**state 全字段**（跨模块共享，理解任何交互前先看这张表）：

| 字段 | 含义 |
|---|---|
| `dpr / W / H` | 设备像素比、canvas CSS 尺寸（逻辑像素） |
| `minP / maxP` | Y 轴价格范围，随可视区间动态变化（初始 400/750 只是占位） |
| `viewStart / viewEnd` | 可视窗口的数据索引 [起, 闭区间]，**核心状态** |
| `crosshairIdx` | 十字线所在索引，-1 = 隐藏 |
| `selMode` | true = 正在画选区（按钮变为"取消选区"，光标 crosshair） |
| `selDraftA` | 本次绘制起点（松手前），-1 = 未在绘制 |
| `selA / selB` | 持久选区起止（≥0 表示存在选区，画完保留、可继续拖动缩放） |
| `dragging / dragStartX / dragStartView` | 鼠标拖动起点快照 |
| `touchStartX / touchStartView` | 触摸拖动起点快照 |
| `curFilter / curSearch` | 事件表筛选类型 / 搜索词 |
| `lastBt` | 最近一次回测结果 `{s,e,values,LEVELS,levelSeg,ddEvents}`，供 Tab/页面切换重绘 |

---

## 4. geometry.js — 坐标映射纯函数

| 函数 | 说明 |
|---|---|
| `idxToX(i)` | 数据索引 → X 像素，按可视窗口线性映射 |
| `priceToY(p)` | 价格 → Y 像素（Y 轴反向） |
| `xToIdx(x)` | X 像素 → 数据索引（round） |
| `dateToIdx(s)` | 日期 → 索引：先精确匹配；失败则取 `YYYY-MM` 前缀**匹配该月第一个交易日**。匹配不到返回 -1（该事件按钮不显示）。这支撑了 `"2026-08中旬"` 这类模糊日期 |

---

## 5. chart.js — 主图绘制引擎

| 函数 | 要点 |
|---|---|
| `fillQuoteStrip()` | 头部数据带：最新收盘、累计涨跌（vs 首日）、52周高/低（全量 max/min）、数据日 |
| `updateScale()` | Y 轴自适应：取可视区间内 low 的最小值与 high 的最大值，上下各留 5% 边距。TradingView 式 auto-scale |
| `updateRangeChg()` | 图表头部"区间涨幅"标签：**有持久选区时显示选区涨幅，否则跟随可视区间**，拖动/缩放/选区实时更新 |
| `resize()` | DPR 适配：`canvas.width = W*dpr`、`style.width = W px`、`ctx.setTransform(dpr,…)`，不处理会 Retina 模糊 |
| `draw()` | 主绘制，顺序：背景 → 网格+双Y轴 → X 日期标签 → 0% 基准虚线 → K线 → 选区遮罩 → 十字线 |

**draw() 内的关键常量**：
- 网格 5 段；左轴标价格，右轴标相对 `basePrice` 的涨跌幅（正绿负红）
- X 标签数量 `clamp(宽/90, 3, 8)`，完整 `YYYY-MM-DD` 格式（**必须带年份**，踩过坑）
- 蜡烛宽度 `clamp(plotW/(span+1)*0.7, 1, 12)`；影线 1px，实体最小 1px
- 选区遮罩金色 `#d4af37`，半透明填充 + 虚线边界 + 顶部涨跌幅标签 + 底部两个黄底日期标签
- 十字线：虚线 + 黄色高亮圆点（#e8cf6f）+ 右侧价格标签 + 底部日期标签

**`showHoverTooltip(mx, idx, ty)`**：六行浮窗——日期 / OHLC / 收盘日涨跌 / 最高vs开盘 / 最低vs开盘 / 累计涨跌（vs basePrice）。普通悬停与选区绘制中共用。

---

## 6. markers.js — 事件标注层

`placeEventMarkers()`：清空 `#eventBar` → 遍历 EVENTS → `dateToIdx` 定位 → 只渲染可视区间内的 → 同 X 位置防重叠：`while (placed.some(p => |Δx|<28 && |Δy|<16)) yOffset += 16`（同日多事件垂直错位，步进 16px）→ 竖线从按钮下缘拉到该日收盘价位置 → 按钮（类名 = 类型，文本 = 标题）`onclick = showModal(i)`。

**调用时机**：每次 `draw()` 改变视图后都必须跟着调 `placeEventMarkers()`（拖动/缩放/选区/窗口 resize 全部如此）。新代码里加了改视图的逻辑，别忘了这一对调用。

---

## 7. interaction.js — 交互层（副作用模块，顶层即绑定）

| 交互 | 实现要点 |
|---|---|
| 拖动平移 | mousedown 记 `dragStartView` 快照，mousemove 按位移换算 idxShift 平移，边界钳制（span 不变贴边） |
| 滚轮缩放 | 指数映射 `factor = exp(deltaY * 0.002)`（行模式 deltaY×40 先统一为像素）。**连续滚动的指数相乘 = 指数相加，天然连续平滑**，缩放量跟随触控板手势。锚点 = 鼠标所在索引的视口比例不变；newSpan 钳制 [8, totalLen-1] |
| 区间选区状态机 | 见下方专项说明 |
| 触屏 | touchstart/touchmove 单指拖动，逻辑同鼠标平移（touchmove preventDefault 防页面滚动） |
| 工具栏 | 放大（两侧各收 8%，最小 span 8）/ 缩小（两侧各扩 12%，钳到边界）/ 重置（清选区+看全部）/ 跳最新（最后 120 天） |
| Esc 层级 | 先关 modal（若开着），否则清选区/退出选区模式 |

**选区状态机**（`selMode / selDraftA / selA / selB`）：

```
无选区点按钮 → selMode=true（画选区模式，光标 crosshair）
  按下 → selDraftA=selA=selB=按下索引；拖动 → selB 跟随 + tooltip 照常显示
  松手 → 若 b−a≥2：固定为持久选区，视口跳转到选区±12% 边距，自动退出选区模式
         若 b−a<2：视为无效，仅退出绘制状态
画选区中再点按钮 → 取消本次绘制，退出选区模式
有持久选区时点按钮 → 清除选区并退出（恢复可拖动）
Esc → 等价"清除并退出"
```

设计意图：**画完选区自动退出选区模式恢复拖动**，用户不用再点一次按钮；"取消选区"= 清除并退出。只有选区模式下才用 crosshair 光标。

---

## 8. table.js / modal.js / rules.js — 展示层

- **table.js**：`renderStats()` 渲染 5 张统计卡（总数 / FOMC / CPI / 非农 / GDP+财报+特殊合并一张）。`renderTable()` 按筛选+搜索过滤（搜索命中 日期+标题+核心数据+逻辑 四字段，不区分大小写）后**倒序**渲染（最新在最上）。表格里的类型标签用内联 `onclick`，通过 `window.__showModal(idx)` 桥接到模块内的 `showModal`——**这是唯一暴露到 window 的函数**。
- **modal.js**：`showModal(evIdx)` 填充弹窗（核心数据/逻辑/涨跌徽章），`overlay.classList.add('show')`。关闭：X 按钮 / 点遮罩空白处 / Esc（interaction 统一处理）。注意标题和逻辑字段走 textContent，核心数据走 innerHTML（数据可信，支持 `<b>`）。
- **rules.js**：`renderRules()` 渲染六大规律卡；`ev` 序号 → 事件对象查找后展示证据行（日期/类型/去标签描述/涨跌徽章）；点击整卡 toggle 展开。涨跌徽章颜色按 §2.3 的正则约定提取。

---

## 9. backtest.js — 回测引擎与回撤分析

### 9.1 计算模型（方法论的根基，改动前必读）

- **日期定位**：买入取 `>= 所选日期` 的第一个交易日（`findStartIdx`），卖出取 `<= 所选日期` 的最后一个（`findEndIdx`）——非交易日输入天然容错。
- **逐日复利**：`values[i−s] = values[i−s−1] × (prices[i] / prices[i−1])`。每日金额 = 前日金额 × 当日收盘比。
- **分批让出主线程**：每 40 天 `await setTimeout(0)` 刷新进度条。
- **指标定义**（全部基于逐日复利金额）：

| 指标 | 定义 |
|---|---|
| 实际收益率 | `finalVal/amt − 1`（复利，真实盈亏） |
| 名义收益率 | 每日涨跌幅的**算术加总** |
| 复利差 | 名义 − 实际（pp），展示波动路径的损耗 |
| 年化 | 几何年化 `pow(finalVal/amt, 365/自然日) − 1` |
| 最大回撤 | 峰谷追踪每日金额序列 |
| 修复天数 | 谷底回到前高的**交易日**数；修复强度 = 谷→修复完成日均涨幅（%/日） |

- **独立回撤事件**：峰→谷→修复回前高算一次（`ddEvents: {p, v, r, dd}`），**不能用滚动峰值逐日计数**——这是明确的方法论决定。
- **回撤级别**：LEVELS = [5,10,15,20,25,30]，每个回撤事件**只归入它达到的最高档**（去重），不做逐档重复计数。

### 9.2 绘制（drawBtChart）

一个函数画两种图（`showDD` 开关）：Tab1 干净曲线（金色 `#c9a84c` 1.8px + 渐变填充 + 最大回撤区间浅红底 + 峰谷标记）；Tab2 叠加级别色块（`DD_COLORS` 六档色）与修复阶段绿色块（亮绿→深绿按修复强度插值，alpha 随强度加深，不画文字保持图面干净）。

**两个易错点（源码注释里已写明）**：
1. 尺寸从**父容器** `.bt-chart-box` 读取，避免 canvas 自身的 `style.width/height` 自锁；
2. Tab/页面切换时 `display:none → block` 后 layout 需要一帧，用 `requestAnimationFrame` 等下一帧再重绘（`state.lastBt` 缓存参数）。

### 9.3 页面导航（initPageNav）

宏观走势 / 模拟回测两页切换；切到回测页时若有上次结果，rAF 重绘两个 canvas（同上原因）。

---

## 10. 性能与扩展注记

- **重绘模型**：每次 mousemove（悬停）都全量 `draw()`，但只画可视窗口。当前 730 点 × 简单图形没有性能问题（2026-11 实测：1255 根全区间约 4ms/帧，7752 根约 15ms）；如果未来加均线/成交量等更多图层，先考虑：悬停时只重绘十字线图层（离屏 canvas 分层），而不是优化单次 draw。
- **markers 是 innerHTML 重建**（`eventBar.innerHTML = ''` 后逐个 append），非位置更新。150 个事件规模没问题；若实现"事件 hover 预览"等新功能，注意别在每个 marker 上挂重逻辑。
- **新增图表功能**（均线/成交量）的落点：数据加工放 store.js 派生区或独立模块，绘制放 chart.js `draw()`，不要在 interaction 里画。
- **tooltip 事件标签**（2026-11-28）：store.js 维护 `eventsByDate`（日期→事件下标 Map，setEra 重建）；chart.js `showHoverTooltip` 在日期下方渲染当日事件彩色标签（`.tip-ev`，`pointer-events:auto` 单独可点），点击调 `showModal(下标)`；interaction.js 监听 canvas click（非拖动/非选区）打开当日首个事件。事件标签颜色按类型：fomc 紫/cpi 红/nfp 黄/gdp 绿/earn 青/special 淡紫。
- **金色十字线**（2026-11-28）：`draw()` 绘制十字线时查 `eventsByDate`——有事件的 K 线，竖虚线+收盘价横虚线用金色 `rgba(232,207,111,.85)`（1.5px），无事件保持灰 `rgba(180,170,155,.3)`（1px）；interaction.js 悬停事件 K 线时 `canvas.style.cursor='pointer'`，离开/普通 K 线恢复 `crosshair`。组合语义：金色虚线+pointer+tooltip 事件标签 = 这根 K 线可点击弹事件。
- **版本参数纪律**：所有 import 与 index.html 资源引用带 `?v=版本号`（统一由 `scripts/bump_version.py` 升级，`validate_data.py` 校验全局一致）。凡改了会被浏览器加载的文件（index.html、css/、js/，含数据文件）提交前都要升——否则浏览器沿用旧缓存，混版本缓存会导致模块图崩溃/功能失效（已两次踩坑）。
- **数据增长**：qqq-data.js 是单行大数组，git diff 可读性差是已知代价（换来 python 脚本简单追加）；若未来引入周线聚合，建议新开导出常量而非改 QQQ_DATA 语义。

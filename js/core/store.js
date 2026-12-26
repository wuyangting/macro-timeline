/* ============================================
   Store — 全局状态管理
   集中管理 DOM 引用、数据派生数组与可变视图状态，
   供所有模块通过 import 共享，避免全局变量污染。

   时代（Era）机制：数据层有多个时代数据集（近三年 / 2020-23 历史），
   setEra() 重派生数据数组——import 的派生绑定是活的（ES Module 语义），
   所有模块自动拿到新时代的数据；重绘由调用方触发（main.js 的 applyEra）。
   ============================================ */
import { QQQ_DATA } from '../data/qqq-data.js?v=20261128d';
import { EVENTS } from '../data/events.js?v=20261128d';
import { QQQ_DATA_2020, EVENTS_2020 } from '../data/era-2020.js?v=20261128d';

// ---- DOM 引用 ----
export const canvas = document.getElementById('chartCanvas');
export const ctx = canvas.getContext('2d');
export const wrap = document.getElementById('canvasWrap');
export const eventBar = document.getElementById('eventBar');
export const tooltip = document.getElementById('tooltip');

// 图表内边距（左/右/上/下）
export const PAD = { l: 56, r: 52, t: 24, b: 28 };

// ---- 时代注册表 ----
// 注意：rules.js 直接使用 DEFAULT_ERA 的事件（六大规律只在近三年时代展示）
export const ERAS = {
  recent:   { key: 'recent',   label: '近三年', data: QQQ_DATA,      events: EVENTS },
  '2020-23': { key: '2020-23', label: '2020-23', data: QQQ_DATA_2020, events: EVENTS_2020 },
};
export const DEFAULT_ERA = 'recent';

// ---- 数据派生（活绑定：setEra 后所有 importer 自动看到新时代数组） ----
export let dates, opens, highs, lows, prices, totalLen, basePrice, events;
export let eventsByDate; // Map: 日期字符串 → 该日事件在 events 数组中的下标数组（tooltip/点击直达用）

// ---- 可变状态（跨模块共享，统一经由此对象读写） ----
export const state = {
  // 当前时代（setEra 维护）
  era: null,

  // Canvas 尺寸 / DPR
  dpr: window.devicePixelRatio || 1,
  W: 0,
  H: 0,

  // Y 轴范围（动态跟随可视区间）
  minP: 400,
  maxP: 750,

  // 视图窗口 [startIndex, endIndex]
  viewStart: 0,
  viewEnd: 0,

  // 十字线状态（-1 = 不显示）
  crosshairIdx: -1,

  // 区间选区状态机
  selMode: false,   // true = 正在画选区
  selDraftA: -1,    // 本次绘制起点
  selA: -1,         // 持久选区起点（>=0 表示存在选区）
  selB: -1,         // 持久选区终点

  // 鼠标拖动
  dragging: false,
  dragStartX: 0,
  dragStartView: [0, 0],

  // 触摸拖动
  touchStartX: 0,
  touchStartView: [0, 0],

  // 表格筛选 / 搜索
  curFilter: 'all',
  curSearch: '',

  // 图表标注类型过滤（null=全部；点击统计卡切换，与表格筛选独立）
  chartFilter: null,

  // 最近一次回测参数（供 Tab/页面切换重绘）
  lastBt: null,
};

// 激活时代：重派生数据数组 + 重置视图/交互状态。
// 不负责重绘——调用方（main.js 的 applyEra）负责触发全部渲染。
export function setEra(key) {
  const era = ERAS[key];
  if (!era) throw new Error('未知时代: ' + key);
  state.era = key;
  dates  = era.data.map(d => d[0]);
  opens  = era.data.map(d => d[1]);
  highs  = era.data.map(d => d[2]);
  lows   = era.data.map(d => d[3]);
  prices = era.data.map(d => d[4]); // close
  totalLen  = era.data.length;
  basePrice = prices[0];            // 涨跌幅基准价（首个数据点）
  events    = era.events;
  eventsByDate = new Map();         // 日期 → 事件下标数组（同日多事件保序）
  events.forEach((ev, i) => {
    const arr = eventsByDate.get(ev[1]);
    if (arr) arr.push(i); else eventsByDate.set(ev[1], [i]);
  });

  // 视图与交互状态重置（默认显示最后 120 个交易日）
  state.minP = 400;
  state.maxP = 750;
  state.viewStart = Math.max(0, totalLen - 120);
  state.viewEnd = totalLen - 1;
  state.crosshairIdx = -1;
  state.selMode = false;
  state.selDraftA = -1;
  state.selA = -1;
  state.selB = -1;
  state.chartFilter = null;
  state.lastBt = null;
}

// 初始派生（默认时代）
setEra(DEFAULT_ERA);

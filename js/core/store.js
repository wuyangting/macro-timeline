/* ============================================
   Store — 全局状态管理
   集中管理 DOM 引用、数据派生数组与可变视图状态，
   供所有模块通过 import 共享，避免全局变量污染。
   ============================================ */
import { QQQ_DATA } from '../data/qqq-data.js';

// ---- DOM 引用 ----
export const canvas = document.getElementById('chartCanvas');
export const ctx = canvas.getContext('2d');
export const wrap = document.getElementById('canvasWrap');
export const eventBar = document.getElementById('eventBar');
export const tooltip = document.getElementById('tooltip');

// 图表内边距（左/右/上/下）
export const PAD = { l: 56, r: 52, t: 24, b: 28 };

// ---- 数据派生（只读） ----
export const dates = QQQ_DATA.map(d => d[0]);
export const opens  = QQQ_DATA.map(d => d[1]);
export const highs  = QQQ_DATA.map(d => d[2]);
export const lows   = QQQ_DATA.map(d => d[3]);
export const prices = QQQ_DATA.map(d => d[4]); // close
export const totalLen = QQQ_DATA.length;
export const basePrice = prices[0]; // 涨跌幅基准价（首个数据点）

// ---- 可变状态（跨模块共享，统一经由此对象读写） ----
export const state = {
  // Canvas 尺寸 / DPR
  dpr: window.devicePixelRatio || 1,
  W: 0,
  H: 0,

  // Y 轴范围（动态跟随可视区间）
  minP: 400,
  maxP: 750,

  // 视图窗口 [startIndex, endIndex]
  viewStart: 0,
  viewEnd: totalLen - 1,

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

  // 最近一次回测参数（供 Tab/页面切换重绘）
  lastBt: null,
};

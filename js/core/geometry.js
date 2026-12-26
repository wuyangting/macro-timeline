/* ============================================
   Geometry — 纯坐标映射工具
   索引 <-> 像素坐标、日期 -> 索引 的换算，
   不依赖任何绘制逻辑，供 chart / markers / interaction 复用。
   ============================================ */
import { PAD, dates, state } from './store.js?v=20261128d';

// 数据索引 -> X 像素
export function idxToX(i) {
  const plotW = state.W - PAD.l - PAD.r;
  return PAD.l + ((i - state.viewStart) / (state.viewEnd - state.viewStart || 1)) * plotW;
}

// 价格 -> Y 像素
export function priceToY(p) {
  const plotH = state.H - PAD.t - PAD.b;
  return PAD.t + (1 - (p - state.minP) / (state.maxP - state.minP)) * plotH;
}

// X 像素 -> 数据索引
export function xToIdx(x) {
  const plotW = state.W - PAD.l - PAD.r;
  return Math.round(state.viewStart + ((x - PAD.l) / plotW) * (state.viewEnd - state.viewStart));
}

// 日期字符串 -> 索引（支持模糊匹配："2024-05中旬" -> 最近5月）
export function dateToIdx(dateStr) {
  let idx = dates.indexOf(dateStr);
  if (idx >= 0) return idx;
  const m = dateStr.match(/(\d{4})-(\d{2})/);
  if (m) {
    const prefix = m[0];
    for (let i = 0; i < dates.length; i++) {
      if (dates[i].startsWith(prefix)) return i;
    }
  }
  return -1;
}

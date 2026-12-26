/* ============================================
   Chart — Canvas 图表绘制引擎
   负责：行情数据带、Y轴自适应、K线绘制、选区遮罩、十字线、tooltip
   ============================================ */
import {
  canvas, ctx, wrap, tooltip, PAD,
  dates, opens, highs, lows, prices, basePrice, totalLen,
  state, events, eventsByDate,
} from './store.js?v=20261226a';
import { idxToX, priceToY, xToIdx } from './geometry.js?v=20261226a';
import { showModal } from './modal.js?v=20261226a';

// 填充顶部行情数据带
export function fillQuoteStrip() {
  const last = prices.length - 1;
  const lastC = prices[last];
  const fullChg = (lastC / prices[0] - 1) * 100;
  const hi = Math.max(...highs);
  const lo = Math.min(...lows);
  const s = (el, val, cls) => {
    const e = document.getElementById(el);
    if (e) { e.textContent = val; e.className = 'qs-v' + (cls || ''); }
  };
  s('qsLast', lastC.toFixed(2));
  s('qsChg', (fullChg >= 0 ? '+' : '') + fullChg.toFixed(2) + '%', fullChg >= 0 ? ' up' : ' down');
  s('qsHi', hi.toFixed(2));
  s('qsLo', lo.toFixed(2));
  s('qsDate', dates[last]);
}

// Y轴范围：动态跟随当前可视区间（TradingView风格 auto-scale）
export function updateScale() {
  let vMin = Infinity, vMax = -Infinity;
  for (let i = state.viewStart; i <= state.viewEnd; i++) {
    if (lows[i] < vMin) vMin = lows[i];
    if (highs[i] > vMax) vMax = highs[i];
  }
  const pad = (vMax - vMin) * 0.05; // 上下各留5%边距
  state.minP = vMin - pad;
  state.maxP = vMax + pad;
}

// 更新图表头部区间涨幅标签：优先显示手动选区，否则跟随可视区间
export function updateRangeChg() {
  const el = document.getElementById('rangeChg');
  if (!el) return;
  let s, e;
  if (state.selA >= 0 && state.selB >= 0 && state.selA !== state.selB) {
    s = Math.min(state.selA, state.selB);
    e = Math.max(state.selA, state.selB);
  } else {
    s = Math.max(0, state.viewStart);
    e = Math.min(totalLen - 1, state.viewEnd);
  }
  const chg = (prices[e] / prices[s] - 1) * 100;
  const cls = chg >= 0 ? 'up' : 'down';
  el.className = 'range-chg ' + cls;
  const label = (state.selA >= 0 && state.selB >= 0 && state.selA !== state.selB) ? '选区涨幅' : '区间涨幅';
  el.innerHTML = `${label} <b>${(chg >= 0 ? '+' : '') + chg.toFixed(2)}%</b> <span style="color:var(--muted);font-weight:400">${dates[s]} ~ ${dates[e]}</span>`;
}

// Canvas 尺寸调整（DPR 适配 + 重绘）
export function resize() {
  const r = wrap.getBoundingClientRect();
  state.W = r.width;
  state.H = r.height;
  canvas.width = state.W * state.dpr;
  canvas.height = state.H * state.dpr;
  canvas.style.width = state.W + 'px';
  canvas.style.height = state.H + 'px';
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  draw();
}

// 主绘制：K线 + 网格 + 选区 + 十字线
export function draw() {
  updateScale();
  updateRangeChg();
  ctx.clearRect(0, 0, state.W, state.H);
  // bg
  ctx.fillStyle = '#171512';
  ctx.fillRect(0, 0, state.W, state.H);

  // grid + Y labels (left: price, right: % change from base)
  ctx.strokeStyle = 'rgba(120,112,100,.35)';
  ctx.lineWidth = 1;
  ctx.font = '10px sans-serif';
  const ySteps = 5;
  for (let i = 0; i <= ySteps; i++) {
    const p = state.minP + (state.maxP - state.minP) * i / ySteps;
    const y = priceToY(p);
    const pct = ((p - basePrice) / basePrice * 100);
    ctx.beginPath(); ctx.moveTo(PAD.l, y); ctx.lineTo(state.W - PAD.r, y); ctx.stroke();
    // left: price
    ctx.fillStyle = '#9a9288';
    ctx.textAlign = 'right';
    ctx.fillText('$' + p.toFixed(0), PAD.l - 6, y + 3);
    // right: % change
    ctx.fillStyle = pct >= 0 ? '#22c55e' : '#ef4444';
    ctx.textAlign = 'left';
    ctx.fillText((pct >= 0 ? '+' : '') + pct.toFixed(1) + '%', state.W - PAD.r + 6, y + 3);
  }

  // X labels (with year)
  const labelCount = Math.min(8, Math.max(3, Math.floor((state.W - PAD.l - PAD.r) / 90)));
  for (let i = 0; i <= labelCount; i++) {
    const idx = Math.round(state.viewStart + (state.viewEnd - state.viewStart) * i / labelCount);
    if (idx < 0 || idx >= totalLen) continue;
    const x = idxToX(idx);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9a9288';
    ctx.fillText(dates[idx], x, state.H - PAD.b + 16);
  }

  // Baseline (0% change reference line)
  const baseY = priceToY(basePrice);
  ctx.strokeStyle = 'rgba(180,170,155,.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(PAD.l, baseY); ctx.lineTo(state.W - PAD.r, baseY); ctx.stroke();
  ctx.setLineDash([]);

  // Candlesticks (K线图)
  const candleW = Math.max(1, Math.min(12, (state.W - PAD.l - PAD.r) / (state.viewEnd - state.viewStart + 1) * 0.7));
  for (let i = state.viewStart; i <= state.viewEnd; i++) {
    const x = idxToX(i);
    const o = opens[i], h = highs[i], l = lows[i], c = prices[i];
    const yO = priceToY(o), yH = priceToY(h), yL = priceToY(l), yC = priceToY(c);
    const isUp = c >= o;
    const color = isUp ? '#22c55e' : '#ef4444';
    // Wick (影线)
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, yH); ctx.lineTo(x, yL); ctx.stroke();
    // Body (实体)
    const bodyTop = Math.min(yO, yC), bodyBot = Math.max(yO, yC);
    const bodyH = Math.max(1, bodyBot - bodyTop);
    ctx.fillStyle = color;
    ctx.fillRect(x - candleW / 2, bodyTop, candleW, bodyH);
  }

  // 选区遮罩（手动区间裁剪，绘制中或持久选区均显示）
  if (state.selA >= 0 && state.selB >= 0 && state.selA !== state.selB) {
    const a = Math.min(state.selA, state.selB), b = Math.max(state.selA, state.selB);
    const x1 = idxToX(a), x2 = idxToX(b);
    ctx.fillStyle = 'rgba(212,175,55,.14)';
    ctx.fillRect(x1, PAD.t, x2 - x1, state.H - PAD.t - PAD.b);
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(x1, PAD.t); ctx.lineTo(x1, state.H - PAD.b);
    ctx.moveTo(x2, PAD.t); ctx.lineTo(x2, state.H - PAD.b); ctx.stroke();
    ctx.setLineDash([]);
    // 顶部区间涨跌幅标签
    const chg = (prices[b] / prices[a] - 1) * 100;
    const cls = chg >= 0 ? '#22c55e' : '#ef4444';
    const lblW = 200, lblH = 22;
    const cx = (x1 + x2) / 2;
    const lblX = Math.max(PAD.l, Math.min(state.W - PAD.r - lblW, cx - lblW / 2));
    ctx.fillStyle = 'rgba(23,21,18,.9)';
    ctx.fillRect(lblX, PAD.t + 2, lblW, lblH);
    ctx.strokeStyle = 'rgba(212,175,55,.5)'; ctx.strokeRect(lblX, PAD.t + 2, lblW, lblH);
    ctx.fillStyle = cls; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText((chg >= 0 ? '+' : '') + chg.toFixed(2) + '%  ' + dates[a] + ' → ' + dates[b], lblX + lblW / 2, PAD.t + 17);
    // 选区起止日期标签（边界线下方，黄底黑字，跟随边界线移动）
    const dLabel = (x, d) => {
      ctx.fillStyle = '#1a1815';
      const w = 76, h = 16;
      const dx = Math.max(PAD.l, Math.min(state.W - PAD.r - w, x - w / 2));
      ctx.fillRect(dx, state.H - PAD.b + 2, w, h);
      ctx.fillStyle = '#e8cf6f';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d, dx + w / 2, state.H - PAD.b + 14);
    };
    dLabel(x1, dates[a]);
    dLabel(x2, dates[b]);
  }

  // Crosshair (十字线)
  if (state.crosshairIdx >= 0 && state.crosshairIdx >= state.viewStart && state.crosshairIdx <= state.viewEnd) {
    const cx = idxToX(state.crosshairIdx);
    const cy = priceToY(prices[state.crosshairIdx]); // close price for crosshair
    const hasEv = !!(eventsByDate.get(dates[state.crosshairIdx]) || []).length;
    // vertical line（有事件的 K 线 → 金色虚线，提示可点击弹出事件详情）
    ctx.strokeStyle = hasEv ? 'rgba(232,207,111,.85)' : 'rgba(180,170,155,.3)';
    ctx.lineWidth = hasEv ? 1.5 : 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(cx, PAD.t); ctx.lineTo(cx, state.H - PAD.b); ctx.stroke();
    // horizontal line
    ctx.beginPath(); ctx.moveTo(PAD.l, cy); ctx.lineTo(state.W - PAD.r, cy); ctx.stroke();
    ctx.setLineDash([]);
    // highlight dot
    ctx.fillStyle = '#e8cf6f';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f0ebe3';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // price label on right axis
    ctx.fillStyle = '#1a1815';
    ctx.fillRect(state.W - PAD.r + 1, cy - 9, 46, 18);
    ctx.fillStyle = '#e8cf6f';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('$' + prices[state.crosshairIdx].toFixed(1), state.W - PAD.r + 24, cy + 4);
    // date label on bottom axis
    ctx.fillStyle = '#1a1815';
    ctx.fillRect(cx - 38, state.H - PAD.b + 2, 76, 16);
    ctx.fillStyle = '#e8cf6f';
    ctx.font = '10px sans-serif';
    ctx.fillText(dates[state.crosshairIdx], cx, state.H - PAD.b + 14);
  }
}

// 通用悬停信息浮窗：显示日期/OHLC/日涨跌/累计涨跌（普通悬停与选区模式共用）
export function showHoverTooltip(mx, idx, ty) {
  const o = opens[idx], h = highs[idx], l = lows[idx], c = prices[idx];
  const dayChg = idx > 0 ? ((c - prices[idx - 1]) / prices[idx - 1] * 100) : 0;
  const totChg = ((c - basePrice) / basePrice * 100);
  const highChg = ((h - o) / o * 100);
  const lowChg = ((l - o) / o * 100);
  const dcClass = dayChg >= 0 ? '#22c55e' : '#ef4444';
  const tcClass = totChg >= 0 ? '#22c55e' : '#ef4444';
  const hcClass = highChg >= 0 ? '#22c55e' : '#ef4444';
  const lcClass = lowChg >= 0 ? '#22c55e' : '#ef4444';
  tooltip.style.display = 'block';
  tooltip.style.left = Math.min(mx + 12, state.W - 160) + 'px';
  tooltip.style.top = (ty - 10) + 'px';
  // 当日事件标签（若有）：日期下方、OHLC 上方，点击直达事件详情
  const evIdxs = eventsByDate.get(dates[idx]) || [];
  const evHtml = evIdxs.length
    ? `<div class="tip-evs">${evIdxs.map(i => `<span class="tip-ev t-${events[i][2]}" data-i="${i}">${events[i][3]}</span>`).join('')}</div>`
    : '';
  tooltip.innerHTML = `<div class="tt-date">${dates[idx]}</div>${evHtml}<div class="tt-price">O $${o.toFixed(2)}  H $${h.toFixed(2)}  L $${l.toFixed(2)}  C $${c.toFixed(2)}</div><div style="color:${dcClass};font-size:12px;margin-top:3px">收盘日涨跌: ${(dayChg >= 0 ? '+' : '') + dayChg.toFixed(2)}%</div><div style="color:${hcClass};font-size:12px">最高vs开盘: ${(highChg >= 0 ? '+' : '') + highChg.toFixed(2)}%</div><div style="color:${lcClass};font-size:12px">最低vs开盘: ${(lowChg >= 0 ? '+' : '') + lowChg.toFixed(2)}%</div><div style="color:${tcClass};font-size:12px;margin-top:2px;border-top:1px solid rgba(154,146,136,.15);padding-top:2px">累计涨跌: ${(totChg >= 0 ? '+' : '') + totChg.toFixed(1)}%</div>`;
  // 事件标签点击 → 打开对应事件详情（与顶部事件按钮同效）
  tooltip.querySelectorAll('.tip-ev').forEach(el => {
    el.onclick = () => showModal(+el.dataset.i);
    // 从标签移出到 tooltip 之外时隐藏浮窗（移向其他标签则保留）
    el.addEventListener('mouseleave', (ev) => {
      if (ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest('#tooltip')) return;
      tooltip.style.display = 'none';
    });
  });
}

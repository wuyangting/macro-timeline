/* ============================================
   Markers — 图表事件标注层
   在 Canvas 上层（eventBar 绝对定位层）绘制事件按钮与竖线，
   处理同一天多事件的防重叠偏移。
   ============================================ */
import { eventBar, PAD, prices, totalLen, state, events } from './store.js?v=20261226a';
import { idxToX, priceToY, dateToIdx } from './geometry.js?v=20261226a';
import { showModal } from './modal.js?v=20261226a';

// 放置当前可视区间内的事件标注（受 state.chartFilter 类型过滤）
export function placeEventMarkers() {
  eventBar.innerHTML = '';
  const placed = [];
  const f = state.chartFilter; // null=全部，或 6 种类型之一

  events.forEach((ev, i) => {
    if (f && ev[2] !== f) return;

    const idx = dateToIdx(ev[1]);
    if (idx < 0 || idx < state.viewStart || idx > state.viewEnd) return;
    const x = idxToX(idx);
    if (x < PAD.l || x > state.W - PAD.r) return;

    // 防重叠：同x位置偏移
    let yOffset = 2;
    while (placed.some(p => Math.abs(p.x - x) < 28 && Math.abs(p.y - yOffset) < 16)) {
      yOffset += 16;
    }
    placed.push({ x, y: yOffset });

    // 竖线
    const line = document.createElement('div');
    line.className = 'ev-line';
    line.style.left = x + 'px';
    line.style.top = (yOffset + 14) + 'px';
    line.style.height = (priceToY(prices[Math.max(0, Math.min(totalLen - 1, idx))]) - yOffset - 14) + 'px';
    eventBar.appendChild(line);

    // 按钮
    const btn = document.createElement('div');
    btn.className = 'ev-marker ' + ev[2];
    btn.style.left = x + 'px';
    btn.style.top = yOffset + 'px';
    btn.textContent = ev[3];
    btn.onclick = () => showModal(i);
    eventBar.appendChild(btn);
  });
}

/* ============================================
   Interaction — 图表交互层
   拖动平移、滚轮缩放、触摸支持、区间选区状态机、十字线、工具栏按钮
   ============================================ */
import { canvas, tooltip, PAD, dates, totalLen, state, eventsByDate } from './store.js?v=20261226a';
import { xToIdx } from './geometry.js?v=20261226a';
import { draw, showHoverTooltip } from './chart.js?v=20261226a';
import { placeEventMarkers } from './markers.js?v=20261226a';
import { closeModal, showModal } from './modal.js?v=20261226a';

// ===================== 区间选区状态机 =====================
//   selMode=true  → 正在画选区（拖动时更新selB）
//   selA/selB>=0  → 存在持久选区标注（画完后保留，可继续拖动/缩放）
function syncSelUI() {
  const b = document.getElementById('btnSel');
  if (b) {
    b.classList.toggle('active', state.selMode);
    b.textContent = state.selMode ? '取消选区' : '区间裁剪';
  }
  canvas.style.cursor = state.selMode ? 'crosshair' : 'grab';
}

export function selToggle() {
  if (state.selMode) {
    // 正在画选区：取消本次绘制，退出选区模式
    state.selMode = false; state.selDraftA = -1;
  } else if (state.selA >= 0 && state.selB >= 0) {
    // 已有持久选区：点击 = 清除选区并退出选区模式（恢复可拖动）
    state.selA = -1; state.selB = -1; state.selMode = false; state.selDraftA = -1;
  } else {
    // 无选区：进入选区模式
    state.selMode = true; state.selDraftA = -1;
  }
  syncSelUI(); draw(); placeEventMarkers();
}

export function clearSel() {
  state.selMode = false; state.selDraftA = -1; state.selA = -1; state.selB = -1;
  syncSelUI(); draw(); placeEventMarkers();
}

// ===================== 鼠标拖动平移 =====================
canvas.addEventListener('mousedown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  if (state.selMode) {
    // 选区模式：按下即开始画选区，不平移
    const idx = xToIdx(mx);
    if (idx >= 0 && idx < totalLen) {
      state.selDraftA = idx; state.selA = idx; state.selB = idx; state.dragging = false;
    }
    draw(); placeEventMarkers();
    return;
  }
  state.dragging = true;
  state.dragStartX = e.clientX;
  state.dragStartView = [state.viewStart, state.viewEnd];
});

window.addEventListener('mouseup', () => {
  if (state.dragging) state.dragging = false;
  // 选区画完：固定选区 → 裁切视图 → 自动退出选区模式（恢复可拖动）
  if (state.selMode && state.selDraftA >= 0) {
    const a = Math.min(state.selDraftA, state.selB);
    const b = Math.max(state.selDraftA, state.selB);
    state.selDraftA = -1;
    if (b - a >= 2) {
      state.selA = a; state.selB = b;
      // 视口放大一点留边
      const span = b - a, pad = Math.round(span * 0.12);
      state.viewStart = Math.max(0, a - pad);
      state.viewEnd = Math.min(totalLen - 1, b + pad);
      state.selMode = false; // 自动退出选区模式
      syncSelUI();
      draw(); placeEventMarkers();
    } else {
      draw(); placeEventMarkers();
    }
  }
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  if (state.selMode) {
    // 选区模式：拖动更新选区右端 + 同步显示 tooltip 日期/价格
    if (state.selDraftA >= 0) {
      const idx = xToIdx(mx);
      if (idx >= 0 && idx < totalLen) {
        state.selB = idx; draw();
        showHoverTooltip(mx, idx, e.clientY - rect.top);
      }
    }
    return;
  }
  if (state.dragging) {
    const dx = e.clientX - state.dragStartX;
    const plotW = state.W - PAD.l - PAD.r;
    const idxShift = Math.round((dx / plotW) * (state.dragStartView[1] - state.dragStartView[0]));
    let ns = state.dragStartView[0] - idxShift;
    let ne = state.dragStartView[1] - idxShift;
    const span = state.dragStartView[1] - state.dragStartView[0];
    if (ns < 0) { ns = 0; ne = span; }
    if (ne > totalLen - 1) { ne = totalLen - 1; ns = ne - span; }
    state.viewStart = ns; state.viewEnd = ne;
    draw(); placeEventMarkers();
  } else {
    // tooltip + crosshair
    if (mx < PAD.l || mx > state.W - PAD.r) {
      if (state.crosshairIdx >= 0) { state.crosshairIdx = -1; draw(); }
      tooltip.style.display = 'none';
      canvas.style.cursor = 'crosshair';
      return;
    }
    const idx = xToIdx(mx);
    if (idx >= 0 && idx < totalLen) {
      if (state.crosshairIdx !== idx) { state.crosshairIdx = idx; draw(); }
      // 有事件的 K 线 → pointer 光标（配合金色虚线提示可点击）
      canvas.style.cursor = (eventsByDate.get(dates[idx]) || []).length ? 'pointer' : 'crosshair';
      showHoverTooltip(mx, idx, e.clientY - rect.top);
    }
  }
});

canvas.addEventListener('mouseleave', (e) => {
  // 光标移入 tooltip 内的可点击事件标签时不隐藏——否则标签在移入瞬间就被藏掉，永远点不到
  if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('#tooltip')) return;
  tooltip.style.display = 'none';
  canvas.style.cursor = 'crosshair';
  if (state.crosshairIdx >= 0) { state.crosshairIdx = -1; draw(); }
});

// ===================== 滚轮缩放 =====================
// TradingView 风格：缩放量直接跟随触控板滚动幅度
// 指数映射：factor=exp(-cur*sens)，连续滚动时指数相乘=相加，天然连续累积
const ZOOM_SENS = 0.002; // 灵敏度：调大更灵敏，调小更柔和
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const cur = (e.deltaMode === 1) ? e.deltaY * 40 : e.deltaY; // 行模式统一为像素
  const factor = Math.exp(cur * ZOOM_SENS); // 触控板方向：向上滚=放大，向下滚=缩小
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const focusIdx = xToIdx(mx);
  const span = state.viewEnd - state.viewStart;
  let newSpan = Math.round(span * factor);
  newSpan = Math.max(8, Math.min(totalLen - 1, newSpan));
  const ratio = (focusIdx - state.viewStart) / span;
  let ns = Math.round(focusIdx - ratio * newSpan);
  let ne = ns + newSpan;
  if (ns < 0) { ns = 0; ne = newSpan; }
  if (ne > totalLen - 1) { ne = totalLen - 1; ns = ne - newSpan; }
  state.viewStart = ns; state.viewEnd = ne;
  draw(); placeEventMarkers();
}, { passive: false });

// ===================== Touch support =====================
canvas.addEventListener('touchstart', (e) => {
  if (e.touches.length === 1) {
    state.touchStartX = e.touches[0].clientX;
    state.touchStartView = [state.viewStart, state.viewEnd];
  }
}, { passive: true });

canvas.addEventListener('touchmove', (e) => {
  if (e.touches.length === 1) {
    e.preventDefault();
    const dx = e.touches[0].clientX - state.touchStartX;
    const plotW = state.W - PAD.l - PAD.r;
    const idxShift = Math.round((dx / plotW) * (state.touchStartView[1] - state.touchStartView[0]));
    let ns = state.touchStartView[0] - idxShift;
    let ne = state.touchStartView[1] - idxShift;
    const span = state.touchStartView[1] - state.touchStartView[0];
    if (ns < 0) { ns = 0; ne = span; }
    if (ne > totalLen - 1) { ne = totalLen - 1; ns = ne - span; }
    state.viewStart = ns; state.viewEnd = ne;
    draw(); placeEventMarkers();
  }
}, { passive: false });

// ===================== 工具栏按钮 =====================
// 点击 K 线（非拖动、非选区模式）→ 当日有事件时打开事件详情（与顶部事件按钮同效）
canvas.addEventListener('click', (e) => {
  if (state.selMode) return;
  const rect = canvas.getBoundingClientRect();
  if (Math.abs(e.clientX - state.dragStartX) > 5) return; // 拖动平移不算点击
  const mx = e.clientX - rect.left;
  const idx = xToIdx(mx);
  if (idx < 0 || idx >= totalLen) return;
  const idxs = eventsByDate.get(dates[idx]);
  if (idxs && idxs.length) showModal(idxs[0]);
});

document.getElementById('btnSel').onclick = selToggle;
document.getElementById('btnZoomIn').onclick = () => {
  const span = state.viewEnd - state.viewStart;
  let ns = state.viewStart + Math.round(span * 0.08);
  let ne = state.viewEnd - Math.round(span * 0.08);
  if (ne - ns < 8) return;
  state.viewStart = ns; state.viewEnd = ne; draw(); placeEventMarkers();
};
document.getElementById('btnZoomOut').onclick = () => {
  const span = state.viewEnd - state.viewStart;
  let ns = state.viewStart - Math.round(span * 0.12);
  let ne = state.viewEnd + Math.round(span * 0.12);
  if (ns < 0) ns = 0;
  if (ne > totalLen - 1) ne = totalLen - 1;
  state.viewStart = ns; state.viewEnd = ne; draw(); placeEventMarkers();
};
document.getElementById('btnReset').onclick = () => {
  clearSel();
  state.viewStart = 0; state.viewEnd = totalLen - 1; draw(); placeEventMarkers();
};
document.getElementById('btnLatest').onclick = () => {
  const span = Math.min(120, totalLen - 1);
  state.viewStart = totalLen - 1 - span; state.viewEnd = totalLen - 1; draw(); placeEventMarkers();
};

// ===================== 全局键盘（Esc） =====================
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const mo = document.getElementById('modalOverlay');
    if (mo.classList.contains('show')) { closeModal(); return; }
    if (state.selMode || state.selA >= 0 || state.selB >= 0) { clearSel(); }
  }
});

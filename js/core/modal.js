/* ============================================
   Modal — 事件详情弹窗
   展示事件日期、标题、核心数据、市场逻辑与当日/后续涨跌徽章。
   ============================================ */
import { EVENTS } from '../data/events.js';

const overlay = document.getElementById('modalOverlay');

// 打开事件详情弹窗
export function showModal(evIdx) {
  const ev = EVENTS[evIdx];
  if (!ev) return;
  document.getElementById('mDate').textContent = ev[1];
  document.getElementById('mTitle').textContent = ev[3];
  document.getElementById('mData').innerHTML = ev[4];
  document.getElementById('mLogic').textContent = ev[5];
  const pctEl = document.getElementById('mPct');
  pctEl.innerHTML = '';
  (ev[6] || []).forEach(p => {
    const b = document.createElement('span');
    b.className = 'pct-badge ' + p.c;
    b.textContent = p.t;
    pctEl.appendChild(b);
  });
  overlay.classList.add('show');
}

// 关闭弹窗
export function closeModal() {
  overlay.classList.remove('show');
}

// 绑定关闭交互（X 按钮 / 点击遮罩 / Esc 由 interaction 统一处理）
document.getElementById('modalClose').onclick = closeModal;
overlay.onclick = (e) => {
  if (e.target.id === 'modalOverlay') closeModal();
};

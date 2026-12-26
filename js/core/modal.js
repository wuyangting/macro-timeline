/* ============================================
   Modal — 事件详情弹窗
   展示事件日期、标题、核心数据、市场逻辑与当日/后续涨跌徽章。
   ============================================ */
import { events } from './store.js?v=20261128d';

const overlay = document.getElementById('modalOverlay');

// 打开事件详情弹窗（evIdx 为当前时代事件数组的下标）
export function showModal(evIdx) {
  const ev = events[evIdx];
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
  // 信源（可选第8位：[{n:媒体名,t:标题,u:链接}]），缺失则隐藏
  let srcEl = document.getElementById('mSrc');
  if (!srcEl) {
    srcEl = document.createElement('div');
    srcEl.id = 'mSrc';
    srcEl.className = 'ev-src';
    document.querySelector('.modal-body').appendChild(srcEl);
  }
  const srcs = ev[7] || [];
  srcEl.innerHTML = srcs.length
    ? '来源：' + srcs.map(s => s.u
        ? `<a href="${s.u}" target="_blank" rel="noopener">${s.n}</a>`
        : `<span title="原始链接未存档，待补">${s.n}</span>`).join(' · ')
    : '';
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

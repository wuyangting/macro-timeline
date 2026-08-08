/* ============================================
   Table — 事件明细表 / 统计卡 / 筛选搜索
   ============================================ */
import { EVENTS } from '../data/events.js';
import { state } from './store.js';
import { showModal } from './modal.js';

// 涨跌徽章 HTML
function pctHtml(arr) {
  if (!arr || !arr.length) return '<span class="pct flat">—</span>';
  return arr.map(p => `<span class="pct ${p.c}">${p.t}</span>`).join(' ');
}

// 渲染事件类型统计卡
export function renderStats() {
  const cnt = { fomc: 0, cpi: 0, nfp: 0, gdp: 0, earn: 0, special: 0 };
  EVENTS.forEach(r => cnt[r[2]]++);
  document.getElementById('stats').innerHTML = `
    <div class="stat"><div class="n" style="color:var(--txt)">${EVENTS.length}</div><div class="l">总事件数</div></div>
    <div class="stat"><div class="n" style="color:#c084fc">${cnt.fomc}</div><div class="l">FOMC决议</div></div>
    <div class="stat"><div class="n" style="color:#fca5a5">${cnt.cpi}</div><div class="l">CPI数据</div></div>
    <div class="stat"><div class="n" style="color:#fcd34d">${cnt.nfp}</div><div class="l">非农NFP</div></div>
    <div class="stat"><div class="n" style="color:#6ee7b7">${cnt.gdp + cnt.earn + cnt.special}</div><div class="l">GDP/财报/特殊</div></div>
  `;
}

// 渲染事件明细表（支持类型筛选 + 关键词搜索）
export function renderTable() {
  let rows = EVENTS.filter(r => {
    if (state.curFilter !== 'all' && r[2] !== state.curFilter) return false;
    if (state.curSearch) {
      const s = state.curSearch.toLowerCase();
      const hay = (r[1] + ' ' + r[3] + ' ' + r[4] + ' ' + r[5]).toLowerCase();
      if (!hay.includes(s)) return false;
    }
    return true;
  });
  // 倒序显示：最新的事件在最上面
  rows = rows.slice().reverse();
  document.getElementById('count').textContent = `共 ${rows.length} 条记录`;
  document.getElementById('tbody').innerHTML = rows.map((r) => {
    return `<tr>
      <td class="idx">${r[0]}</td>
      <td class="date">${r[1]}</td>
      <td><span class="tag ${r[2]}" onclick="window.__showModal(${EVENTS.indexOf(r)})">${r[3]}</span></td>
      <td class="data-cell">${r[4]}</td>
      <td class="logic">${r[5]}<br><span style="display:block;margin-top:4px">${pctHtml(r[6])}</span></td>
    </tr>`;
  }).join('');
}

// 暴露给内联 onclick 的桥接函数（避免全局污染，仅暴露这一个入口）
window.__showModal = (idx) => showModal(idx);

// 绑定筛选按钮与搜索框
document.querySelectorAll('#filters .btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('#filters .btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    state.curFilter = b.dataset.f;
    renderTable();
  };
});

document.getElementById('search').oninput = (e) => {
  state.curSearch = e.target.value.trim();
  renderTable();
};

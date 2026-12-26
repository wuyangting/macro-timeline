/* ============================================
   Table — 事件明细表 / 统计卡 / 筛选搜索
   ============================================ */
import { events, state } from './store.js?v=20261226a';
import { showModal } from './modal.js?v=20261226a';
import { placeEventMarkers } from './markers.js?v=20261226a';

// 涨跌徽章 HTML
function pctHtml(arr) {
  if (!arr || !arr.length) return '<span class="pct flat">—</span>';
  return arr.map(p => `<span class="pct ${p.c}">${p.t}</span>`).join(' ');
}

// 渲染事件类型统计卡（可点击：过滤图表上方的事件标注；点"总事件数"或再次点击=全量）
export function renderStats() {
  const cnt = { fomc: 0, cpi: 0, nfp: 0, gdp: 0, earn: 0, special: 0 };
  events.forEach(r => cnt[r[2]]++);
  const f = state.chartFilter; // null 或 6 种类型之一（gdp/earn/special 独立成卡）
  const act = k => (f === k ? ' active' : '');
  document.getElementById('stats').innerHTML = `
    <div class="stat${act('')}" data-f=""><div class="n" style="color:var(--txt)">${events.length}</div><div class="l">总事件数</div></div>
    <div class="stat${act('fomc')}" data-f="fomc"><div class="n" style="color:#c084fc">${cnt.fomc}</div><div class="l">FOMC决议</div></div>
    <div class="stat${act('cpi')}" data-f="cpi"><div class="n" style="color:#fca5a5">${cnt.cpi}</div><div class="l">CPI数据</div></div>
    <div class="stat${act('nfp')}" data-f="nfp"><div class="n" style="color:#fcd34d">${cnt.nfp}</div><div class="l">非农NFP</div></div>
    <div class="stat${act('gdp')}" data-f="gdp"><div class="n" style="color:#6ee7b7">${cnt.gdp}</div><div class="l">GDP数据</div></div>
    <div class="stat${act('earn')}" data-f="earn"><div class="n" style="color:#b3d6ea">${cnt.earn}</div><div class="l">财报季</div></div>
    <div class="stat${act('special')}" data-f="special"><div class="n" style="color:#d5b1e8">${cnt.special}</div><div class="l">特殊事件</div></div>
  `;
  document.querySelectorAll('#stats .stat').forEach(card => {
    card.onclick = () => {
      const k = card.dataset.f || null;   // "总事件数"卡片 → null（全量）
      // 点总事件数 或 再次点击已激活的类型卡 → 回到全量
      state.chartFilter = (k === null || state.chartFilter === k) ? null : k;
      renderStats();
      placeEventMarkers();
    };
  });
}

// 渲染事件明细表（支持类型筛选 + 关键词搜索）
export function renderTable() {
  let rows = events.filter(r => {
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
      <td><span class="tag ${r[2]}" onclick="window.__showModal(${events.indexOf(r)})">${r[3]}</span></td>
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

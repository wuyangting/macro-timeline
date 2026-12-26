/* ============================================
   Rules — 交易规律卡片（结论先行 + 证据后置）
   渲染规律卡片，点击整卡展开/收起证据事件
   ============================================ */
import { EVENTS, RULES } from '../data/events.js?v=20261226a';

export function renderRules() {
  const box = document.getElementById('rulesBox');
  if (!box) return;
  // 事件序号 → 对象查找
  const evByIdx = {};
  EVENTS.forEach(r => { evByIdx[r[0]] = r; });
  box.innerHTML = RULES.map((r, i) => `
    <div class="rule" data-i="${i}">
      <div class="rule-head">
        <div class="rule-title">
          <div class="rule-no">${r.no}</div>
          <h4>${r.title}</h4>
          <div class="rule-concl">${r.concl}</div>
          <div class="rule-metrics">${r.metrics.map(m => `
            <div class="rule-metric"><span class="rm-v ${m.c}">${m.v}</span><span class="rm-l">${m.l}</span></div>
          `).join('')}</div>
        </div>
      </div>
      <div class="rule-toggle"><span class="arrow">→</span> 查看证据事件（${r.ev.length}）</div>
      <div class="rule-ev">${r.ev.map(id => {
        const e = evByIdx[id]; if (!e) return '';
        // 从涨跌原文提取数字判断红绿（如 "当天 -1.01%" → -1.01）
        const raw = e[6] && e[6][0] ? e[6][0].t : '';
        const m = raw.match(/(-?\d+(?:\.\d+)?)%/);
        const chgNum = m ? parseFloat(m[1]) : null;
        const chgCls = chgNum > 0 ? 'up' : (chgNum < 0 ? 'down' : 'flat');
        return `<div class="rule-ev-item">
          <span class="re-date">${e[1]}</span>
          <span class="re-tag ${e[2]}">${e[3]}</span>
          <span class="re-desc">${e[4].replace(/<[^>]*>/g, '')}</span>
          ${raw ? `<span class="re-chg ${chgCls}">${raw}</span>` : ''}
        </div>`;
      }).join('')}</div>
    </div>
  `).join('');
  // 点击整卡展开/收起；展开高度=前3条证据实际高度，更多证据在容器内滚动
  box.querySelectorAll('.rule').forEach(card => {
    card.addEventListener('click', () => {
      const ev = card.querySelector('.rule-ev');
      const isOpen = card.classList.toggle('open');
      if (isOpen) {
        const items = ev.querySelectorAll('.rule-ev-item');
        if (items.length > 3) {
          // 第3条底边相对容器顶部 + 条目间距6px，即"露出3条"的容器高
          const evTop = ev.getBoundingClientRect().top;
          const third = items[2].getBoundingClientRect();
          ev.style.maxHeight = Math.round(third.bottom - evTop + 6) + 'px';
        } else {
          ev.style.maxHeight = ev.scrollHeight + 'px';
        }
      } else {
        // 先锁定当前高度让过渡起点正确，下一帧归零触发收起动画
        ev.style.maxHeight = ev.scrollHeight + 'px';
        requestAnimationFrame(() => { ev.style.maxHeight = ''; });
      }
    });
  });
}
